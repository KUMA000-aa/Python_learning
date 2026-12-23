from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core import puzzle
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.schemas.puzzle import PuzzlesOut

router = APIRouter(prefix="/puzzles", tags=["puzzles"])


@router.get("", response_model=PuzzlesOut)
def list_puzzles(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    全部章节拼图：每章一幅专属拼图，每关通关解锁对应列的 2 块碎片。
    进度直接从关卡完成状态推导，老数据不用迁移。
    """
    return puzzle.build_puzzles(db, current_user.id)
