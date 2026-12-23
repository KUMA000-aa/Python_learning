from datetime import datetime
from sqlalchemy import Boolean, Column, DateTime, Integer, String, UniqueConstraint
from app.core.database import Base


class UserPuzzlePiece(Base):
    """用户已收集的章节拼图碎片（每关首次通关随机发，不重复）"""

    __tablename__ = "user_puzzle_pieces"
    __table_args__ = (
        UniqueConstraint("user_id", "unit_id", "piece_no", name="uq_user_puzzle_piece"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, index=True, nullable=False)
    unit_id = Column(Integer, index=True, nullable=False)
    piece_no = Column(Integer, nullable=False)  # 0 起，按行优先对应拼图块位置
    created_at = Column(DateTime, default=datetime.utcnow)


class UserPuzzle(Base):
    """用户已拼好并领过奖励的章节拼图（每章每用户一条）"""

    __tablename__ = "user_puzzles"
    __table_args__ = (
        UniqueConstraint("user_id", "unit_id", name="uq_user_puzzle"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, index=True, nullable=False)
    unit_id = Column(Integer, index=True, nullable=False)
    completed = Column(Boolean, default=False, nullable=False)
    coins_awarded = Column(Integer, default=0, nullable=False)
    reward_kind = Column(String(16), default="", nullable=False)  # frame / skin / title
    reward_ref = Column(String(32), default="", nullable=False)
    completed_at = Column(DateTime, nullable=True)
