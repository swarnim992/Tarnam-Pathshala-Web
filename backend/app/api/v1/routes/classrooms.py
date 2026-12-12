import hashlib
import secrets
from datetime import timedelta
from uuid import UUID
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.user import AuditLog, Classroom, ClassroomMembership, ClassroomTeacher, Participant, User
from app.schemas.classroom import (
    ClassroomCreate,
    ClassroomDetail,
    ClassroomEnvelope,
    ClassroomListEnvelope,
    ClassroomPatch,
    ClassroomRead,
    ClassroomTeacherRead,
    StudentEnrollmentCreate,
    StudentEnrollmentEnvelope,
    StudentEnrollmentListEnvelope,
    StudentEnrollmentRead,
    TeacherAssignmentCreate,
    TeacherListEnvelope,
    TeacherSummary,
)

admin_router = APIRouter(prefix="/admin/classrooms", tags=["classrooms"])
teacher_router = APIRouter(prefix="/teacher/classrooms", tags=["classrooms"])


def require_admin(user: User) -> None:
    if user.role != "super_admin":
        raise HTTPException(status_code=403, detail="Administrator access is required.")


def get_classroom(db: Session, classroom_id: UUID) -> Classroom:
    classroom = db.scalar(
        select(Classroom)
        .where(Classroom.id == classroom_id)
        .options(selectinload(Classroom.teachers).selectinload(ClassroomTeacher.teacher))
    )
    if classroom is None:
        raise HTTPException(status_code=404, detail="Classroom not found.")
    return classroom


def serialize_classroom(classroom: Classroom, *, include_teachers: bool = False) -> ClassroomRead | ClassroomDetail:
    base = ClassroomRead.model_validate(classroom)
    if not include_teachers:
        return base
    teachers = [
        ClassroomTeacherRead(
            teacher=TeacherSummary(id=item.teacher.id, full_name=item.teacher.full_name, email=item.teacher.email, role=item.teacher.role),
            assigned_at=item.assigned_at,
            status=item.status,
        )
        for item in classroom.teachers
        if item.status == "active"
    ]
    return ClassroomDetail(**base.model_dump(), teachers=teachers)


def serialize_membership(membership: ClassroomMembership) -> StudentEnrollmentRead:
    return StudentEnrollmentRead(
        participant_id=membership.participant.id,
        full_name=membership.participant.full_name,
        joined_at=membership.joined_at,
        status=membership.status,
        identity_verified=membership.participant.mobile_verified_at is not None,
    )


@admin_router.post("", response_model=ClassroomEnvelope, status_code=status.HTTP_201_CREATED)
def create_classroom(
    payload: ClassroomCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ClassroomEnvelope:
    require_admin(user)
    classroom = Classroom(created_by=user.id, **payload.model_dump())
    db.add(classroom)
    db.commit()
    db.refresh(classroom)
    return ClassroomEnvelope(data=serialize_classroom(classroom))


@admin_router.get("", response_model=ClassroomListEnvelope)
def list_classrooms(
    classroom_status: str | None = Query(default=None, alias="status", pattern="^(active|archived)$"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ClassroomListEnvelope:
    require_admin(user)
    statement = select(Classroom)
    if classroom_status is not None:
        statement = statement.where(Classroom.status == classroom_status)
    classrooms = db.scalars(statement.order_by(Classroom.display_order, Classroom.name)).all()
    return ClassroomListEnvelope(data=[ClassroomRead.model_validate(item) for item in classrooms])


@admin_router.get("/available-teachers", response_model=TeacherListEnvelope)
def list_available_teachers(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TeacherListEnvelope:
    require_admin(user)
    teachers = db.scalars(
        select(User).where(User.role.in_({"teacher", "super_admin"}), User.status == "active").order_by(User.full_name)
    ).all()
    return TeacherListEnvelope(
        data=[TeacherSummary(id=teacher.id, full_name=teacher.full_name, email=teacher.email, role=teacher.role) for teacher in teachers]
    )


@admin_router.get("/{classroom_id}", response_model=ClassroomEnvelope)
def read_classroom(
    classroom_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ClassroomEnvelope:
    require_admin(user)
    return ClassroomEnvelope(data=serialize_classroom(get_classroom(db, classroom_id), include_teachers=True))


@admin_router.patch("/{classroom_id}", response_model=ClassroomEnvelope)
def update_classroom(
    classroom_id: UUID,
    payload: ClassroomPatch,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ClassroomEnvelope:
    require_admin(user)
    classroom = get_classroom(db, classroom_id)
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=422, detail="Provide at least one field to update.")
    if "status" in changes and changes["status"] not in {"active", "archived"}:
        raise HTTPException(status_code=422, detail="Status must be active or archived.")
    for field, value in changes.items():
        setattr(classroom, field, value)
    db.commit()
    db.refresh(classroom)
    return ClassroomEnvelope(data=serialize_classroom(classroom))


@admin_router.post("/{classroom_id}/teachers", response_model=ClassroomEnvelope)
def assign_teacher(
    classroom_id: UUID,
    payload: TeacherAssignmentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ClassroomEnvelope:
    require_admin(user)
    classroom = get_classroom(db, classroom_id)
    teacher = db.get(User, payload.teacher_id)
    if teacher is None or teacher.role not in {"teacher", "super_admin"} or teacher.status != "active":
        raise HTTPException(status_code=404, detail="Active teacher not found.")
    assignment = db.get(ClassroomTeacher, (classroom_id, teacher.id))
    if assignment is None:
        assignment = ClassroomTeacher(classroom_id=classroom_id, teacher_id=teacher.id, assigned_by=user.id)
        db.add(assignment)
    else:
        assignment.status = "active"
        assignment.assigned_by = user.id
        assignment.assigned_at = datetime.now(timezone.utc)
    db.commit()
    return ClassroomEnvelope(data=serialize_classroom(get_classroom(db, classroom_id), include_teachers=True))


@admin_router.delete("/{classroom_id}/teachers/{teacher_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_teacher(
    classroom_id: UUID,
    teacher_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    require_admin(user)
    assignment = db.get(ClassroomTeacher, (classroom_id, teacher_id))
    if assignment is None or assignment.status != "active":
        raise HTTPException(status_code=404, detail="Active classroom assignment not found.")
    assignment.status = "revoked"
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@admin_router.get("/{classroom_id}/students", response_model=StudentEnrollmentListEnvelope)
def list_classroom_students(
    classroom_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> StudentEnrollmentListEnvelope:
    require_admin(user)
    get_classroom(db, classroom_id)
    memberships = db.scalars(
        select(ClassroomMembership)
        .where(ClassroomMembership.classroom_id == classroom_id, ClassroomMembership.status == "active")
        .options(selectinload(ClassroomMembership.participant))
        .order_by(ClassroomMembership.joined_at.desc())
    ).all()
    return StudentEnrollmentListEnvelope(data=[serialize_membership(item) for item in memberships])


@admin_router.post(
    "/{classroom_id}/students",
    response_model=StudentEnrollmentEnvelope,
    status_code=status.HTTP_201_CREATED,
)
def enroll_new_student(
    classroom_id: UUID,
    payload: StudentEnrollmentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> StudentEnrollmentEnvelope:
    require_admin(user)
    classroom = get_classroom(db, classroom_id)
    if classroom.status != "active":
        raise HTTPException(status_code=409, detail="Archived classrooms cannot accept new students.")
    issued_at = datetime.now(timezone.utc)
    claim_code = secrets.token_hex(8).upper()
    participant = Participant(
        full_name=payload.full_name.strip(),
        claim_code_hash=hashlib.sha256(claim_code.encode("ascii")).hexdigest(),
        claim_code_expires_at=issued_at + timedelta(days=30),
    )
    db.add(participant)
    db.flush()
    membership = ClassroomMembership(
        classroom_id=classroom_id,
        participant_id=participant.id,
        assigned_by=user.id,
    )
    db.add(membership)
    db.flush()
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="classroom.student_enrolled",
            target_type="classroom_membership",
            target_id=membership.id,
            metadata_json={"classroom_id": str(classroom_id), "participant_id": str(participant.id)},
        )
    )
    db.commit()
    db.refresh(membership)
    return StudentEnrollmentEnvelope(data=serialize_membership(membership), claim_code=claim_code)


@admin_router.post(
    "/{classroom_id}/students/{participant_id}/end-membership",
    status_code=status.HTTP_204_NO_CONTENT,
)
def end_student_membership(
    classroom_id: UUID,
    participant_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    require_admin(user)
    membership = db.scalar(
        select(ClassroomMembership).where(
            ClassroomMembership.classroom_id == classroom_id,
            ClassroomMembership.participant_id == participant_id,
            ClassroomMembership.status == "active",
        )
    )
    if membership is None:
        raise HTTPException(status_code=404, detail="Active classroom membership not found.")
    membership.status = "ended"
    membership.ended_at = datetime.now(timezone.utc)
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="classroom.student_membership_ended",
            target_type="classroom_membership",
            target_id=membership.id,
            metadata_json={"classroom_id": str(classroom_id), "participant_id": str(participant_id)},
        )
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@teacher_router.get("", response_model=ClassroomListEnvelope)
def list_teacher_classrooms(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ClassroomListEnvelope:
    statement = (
        select(Classroom)
        .join(ClassroomTeacher, ClassroomTeacher.classroom_id == Classroom.id)
        .where(ClassroomTeacher.teacher_id == user.id, ClassroomTeacher.status == "active", Classroom.status == "active")
        .order_by(Classroom.display_order, Classroom.name)
    )
    classrooms = db.scalars(statement).all()
    return ClassroomListEnvelope(data=[ClassroomRead.model_validate(item) for item in classrooms])
