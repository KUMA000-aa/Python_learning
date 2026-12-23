from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core import puzzle
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.schemas.puzzle import PuzzleCompleteOut, PuzzlesOut

router = APIRouter(prefix="/puzzles", tags=["puzzles"])


@router.get("", response_model=PuzzlesOut)
def list_puzzles(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    全部章节拼图：每章一幅专属拼图，每关首次通关随机发 N 块不重复碎片。
    老用户按已通关关卡数自动补齐随机碎片；积齐后在拼图页自己拼好领奖。
    """
    return puzzle.build_puzzles(db, current_user.id)


@router.post("/{unit_id}/complete", response_model=PuzzleCompleteOut)
def complete_puzzle(
    unit_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    拼图拼好后领奖：校验该章碎片已全部集齐，发一次金币 + 专属外观（幂等）。
    """
    try:
        result = puzzle.finish_puzzle(db, current_user, unit_id)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))
    if result is None:
        raise HTTPException(status_code=404, detail="章节不存在")
    return result
