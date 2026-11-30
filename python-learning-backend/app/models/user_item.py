from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, String, UniqueConstraint

from app.core.database import Base


class UserItem(Base):
    """
    用户买到手的东西。

    一件商品一行：装饰类（头像框 / 皮肤 / 称号）永远 qty=1，
    消耗品（复活卡 / 续签卡）买一次 qty+1，用掉一次 qty-1。

    为什么用一张表而不是给 User 加一堆计数字段：
    以后加新道具不用再改表结构，也不用为每种道具写一套读写逻辑。
    """

    __tablename__ = "user_items"
    __table_args__ = (UniqueConstraint("user_id", "item_id", name="uq_user_item"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, index=True, nullable=False)
    item_id = Column(String(64), index=True, nullable=False)  # 复合 id：frame:f3
    kind = Column(String(16), nullable=False)                 # frame / skin / title / consumable
    ref = Column(String(32), nullable=False)                  # 去掉前缀的编号：f3
    qty = Column(Integer, default=1, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
