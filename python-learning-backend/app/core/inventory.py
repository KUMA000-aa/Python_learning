"""
背包读写（用户买到手的东西）

分成两类语义，查的时候要分清：
  · 装饰类（frame / skin / title）：拥有即永久，qty 恒为 1，qty=0 视为没有；
  · 消耗品（consumable）：按张计数，买一次 +1，用一次 -1。

所有「是否拥有」的判断都走这里，避免各处自己写 SQL 出现口径不一致。
"""

from sqlalchemy.orm import Session

from app.models.user_item import UserItem

DECOR_KINDS = ("frame", "skin", "title")


def get_row(db: Session, user_id: int, item_id: str) -> UserItem | None:
    return (
        db.query(UserItem)
        .filter(UserItem.user_id == user_id, UserItem.item_id == item_id)
        .first()
    )


def owned_refs(db: Session, user_id: int, kind: str | None = None) -> set[str]:
    """
    已拥有的编号集合（frame:f3 取 f3）。
    消耗品 qty 为 0 时不算拥有，避免「买过但用完了」还显示已拥有。
    """
    query = db.query(UserItem).filter(
        UserItem.user_id == user_id, UserItem.qty > 0
    )
    if kind:
        query = query.filter(UserItem.kind == kind)
    return {row.ref for row in query.all()}


def counts(db: Session, user_id: int) -> dict[str, int]:
    """消耗品库存：{"revive": 2, "streak": 1}"""
    rows = (
        db.query(UserItem)
        .filter(UserItem.user_id == user_id, UserItem.kind == "consumable")
        .all()
    )
    return {row.ref: int(row.qty or 0) for row in rows}


def add(db: Session, user_id: int, item: dict, qty: int = 1) -> UserItem:
    """
    入库：装饰类只记一次，消耗品累加数量。
    不 commit，由调用方统一提交，保证「扣金币 + 入库」是一个事务。
    """
    row = get_row(db, user_id, item["id"])
    if row is not None:
        row.qty = int(row.qty or 0) + qty if item.get("stackable") else max(int(row.qty or 0), 1)
        return row

    row = UserItem(
        user_id=user_id,
        item_id=item["id"],
        kind=item["kind"],
        ref=item["ref"],
        qty=max(qty, 1),
    )
    db.add(row)
    return row


def add_decor(db: Session, user_id: int, kind: str, ref: str) -> UserItem:
    """
    直接授予一件装饰（成就/任务奖励用，不扣金币）。
    已拥有时原样返回，天然幂等——奖励重复触发不会叠加。
    """
    return add(db, user_id, {"id": f"{kind}:{ref}", "kind": kind, "ref": ref})


def consume(db: Session, user_id: int, item_id: str, qty: int = 1) -> bool:
    """扣一张消耗品；不够则返回 False，调用方负责报错并回滚"""
    row = get_row(db, user_id, item_id)
    if row is None or int(row.qty or 0) < qty:
        return False
    row.qty = int(row.qty or 0) - qty
    return True
