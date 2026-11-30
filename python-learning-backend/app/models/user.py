from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime
from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    openid = Column(String(64), unique=True, index=True, nullable=False)  # 微信唯一标识
    nickname = Column(String(64), nullable=True)
    avatar_url = Column(String(512), nullable=True)
    group_name = Column(String(32), nullable=True)   # 学习小组，用于小组排行榜；为空表示未分组
    exp = Column(Integer, default=0, nullable=False)          # 累计经验，等级由经验推导
    avatar_frame = Column(String(32), default="f1")           # 当前佩戴的头像框 id
    skin = Column(String(32), default="classic")              # 当前皮肤 id（配色主题）
    coins = Column(Integer, default=0, nullable=False)        # 金币余额
    title = Column(String(32), default="", nullable=False)    # 当前佩戴的称号 id，空串表示不戴
    checkin_streak = Column(Integer, default=0, nullable=False)   # 连续签到天数
    last_checkin_date = Column(String(10), nullable=True)     # 上次签到日期 YYYY-MM-DD
    created_at = Column(DateTime, default=datetime.utcnow)
    last_login_at = Column(DateTime, default=datetime.utcnow)