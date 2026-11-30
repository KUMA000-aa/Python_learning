from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core import inventory
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.economy import (
    checkin_reward,
    checkin_state,
    today_str,
)
from app.core.leveling import frames_state, level_progress
from app.core.scoring import STARS_MAX
from app.core.shop import TITLES, build_catalog, find_item, find_title
from app.core.skins import skins_state
from app.models.course import Level
from app.models.progress import UserProgress
from app.models.user import User
from app.schemas.shop import (
    BuyIn,
    BuyOut,
    CheckinIn,
    CheckinOut,
    CheckinStateOut,
    ShopItemOut,
    ShopOut,
    TitleIn,
    TitleOut,
    UseIn,
    UseOut,
)

router = APIRouter(prefix="/shop", tags=["shop"])


def _star_totals(db: Session, user_id: int) -> tuple[int, int]:
    """历史最佳星级之和 / 上限。和 profile 页同一个口径，商店里判断限定皮肤要用。"""
    total = (
        db.query(func.coalesce(func.sum(UserProgress.stars), 0))
        .filter(UserProgress.user_id == user_id)
        .scalar()
        or 0
    )
    level_count = db.query(func.count(Level.id)).scalar() or 0
    return int(total), level_count * STARS_MAX


def _title_row(title_id: str | None) -> dict | None:
    return find_title(title_id)


def _state(db: Session, user: User) -> ShopOut:
    """
    把「商品目录 + 这个用户的持有情况」拼成一份前端直接能渲染的数据。
    判断逻辑全在服务端，前端只按 owned / equipped / affordable 画按钮。
    """
    snapshot = level_progress(user.exp or 0)
    level = snapshot["level"]
    total_stars, max_stars = _star_totals(db, user.id)

    bought = inventory.owned_refs(db, user.id)
    stock = inventory.counts(db, user.id)

    frame_map = {
        f["id"]: f
        for f in frames_state(level, user.avatar_frame, inventory.owned_refs(db, user.id, "frame"))
    }
    skin_map = {
        s["id"]: s
        for s in skins_state(
            level,
            user.skin,
            total_stars,
            max_stars,
            inventory.owned_refs(db, user.id, "skin"),
        )
    }

    coins = int(user.coins or 0)
    items: list[ShopItemOut] = []

    for item in build_catalog():
        ref = item["ref"]
        owned = False
        equipped = False
        count = 0
        hint = ""
        via = ""

        if item["kind"] == "frame":
            frame = frame_map.get(ref)
            if frame:
                owned = bool(frame["unlocked"])
                equipped = bool(frame["equipped"])
                via = frame.get("via") or ""
                hint = "已拥有" if owned else f"Lv{frame['min_level']} 解锁"
        elif item["kind"] == "skin":
            skin = skin_map.get(ref)
            if skin:
                owned = bool(skin["unlocked"])
                equipped = bool(skin["equipped"])
                via = skin.get("via") or ""
                hint = "已拥有" if owned else (skin.get("unlock_hint") or "")
        elif item["kind"] == "title":
            owned = ref in bought
            equipped = (user.title or "") == ref
            hint = "已佩戴" if equipped else ("已拥有" if owned else "用金币解锁")
        else:  # consumable
            count = int(stock.get(ref, 0))
            owned = count > 0
            hint = f"持有 {count} 张" if count else item.get("detail", "")

        items.append(
            ShopItemOut(
                id=item["id"],
                kind=item["kind"],
                kind_name=item["kind_name"],
                ref=ref,
                name=item["name"],
                emoji=item["emoji"],
                desc=item["desc"],
                detail=item.get("detail", ""),
                price=int(item["price"]),
                color=item.get("color", "#58CC02"),
                color2=item.get("color2", item.get("color", "#58CC02")),
                stackable=bool(item.get("stackable", False)),
                owned=owned,
                owned_count=count,
                equipped=equipped,
                unlock_hint=hint,
                via=via,
                affordable=coins >= int(item["price"]),
            )
        )

    # 已拥有的称号，给「佩戴」选择用
    owned_titles = [
        {"id": t["id"], "name": t["name"], "emoji": t["emoji"], "color": t["color"]}
        for t in TITLES
        if t["id"] in bought
    ]
    wearing = _title_row(user.title)

    return ShopOut(
        coins=coins,
        items=items,
        checkin=CheckinStateOut(**checkin_state(user.last_checkin_date, user.checkin_streak)),
        inventory=stock,
        titles=owned_titles,
        title=wearing["id"] if wearing else "",
        title_name=wearing["name"] if wearing else "",
        title_emoji=wearing["emoji"] if wearing else "",
        title_color=wearing["color"] if wearing else "",
    )


def _all_titles() -> list[dict]:
    from app.core.shop import TITLES

    return TITLES


@router.get("", response_model=ShopOut)
def get_shop(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """商店首页：金币、全部商品、签到状态、库存，一次拉齐"""
    return _state(db, current_user)


@router.post("/buy", response_model=BuyOut)
def buy_item(
    payload: BuyIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    兑换商品。四类商品共用这一个接口：
    · 装饰类（框 / 皮肤 / 称号）买一次，之后永久拥有；
    · 消耗品按张买，数量累加。
    扣币与入库在同一个事务里，任何一步失败都不落地。
    """
    item = find_item(payload.item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="商品不存在")

    price = int(item["price"])
    coins = int(current_user.coins or 0)

    # 装饰类不能重复买；已经靠等级/星星拿到的也不能买
    if item["kind"] != "consumable":
        already = _already_owned(db, current_user, item)
        if already:
            raise HTTPException(status_code=400, detail=f"「{item['name']}」已经拥有了")

    if coins < price:
        raise HTTPException(
            status_code=400,
            detail=f"金币不足，还差 {price - coins} 枚",
        )

    current_user.coins = coins - price
    inventory.add(db, current_user.id, item, 1)
    db.commit()
    db.refresh(current_user)

    stock = inventory.counts(db, current_user.id)
    state = _state(db, current_user)
    bought = next((i for i in state.items if i.id == item["id"]), None)

    return BuyOut(
        message=f"已兑换「{item['name']}」",
        coins=int(current_user.coins or 0),
        item=bought
        or ShopItemOut(
            id=item["id"],
            kind=item["kind"],
            kind_name=item["kind_name"],
            ref=item["ref"],
            name=item["name"],
            emoji=item["emoji"],
            desc=item["desc"],
            price=price,
            color=item.get("color", "#58CC02"),
            color2=item.get("color2", ""),
        ),
        inventory=stock,
    )


def _already_owned(db: Session, user: User, item: dict) -> bool:
    """装饰类是否已拥有：买过，或者已经通过等级/星星解锁"""
    snapshot = level_progress(user.exp or 0)
    level = snapshot["level"]

    if item["kind"] == "frame":
        frames = frames_state(level, user.avatar_frame, inventory.owned_refs(db, user.id, "frame"))
        row = next((f for f in frames if f["id"] == item["ref"]), None)
        return bool(row and row["unlocked"])

    if item["kind"] == "skin":
        total_stars, max_stars = _star_totals(db, user.id)
        skins = skins_state(
            level,
            user.skin,
            total_stars,
            max_stars,
            inventory.owned_refs(db, user.id, "skin"),
        )
        row = next((s for s in skins if s["id"] == item["ref"]), None)
        return bool(row and row["unlocked"])

    if item["kind"] == "title":
        return item["ref"] in inventory.owned_refs(db, user.id, "title")

    return False


@router.post("/title", response_model=TitleOut)
def equip_title(
    payload: TitleIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """佩戴/摘下称号。只能戴自己买过的，空串表示摘下。"""
    if not payload.title_id:
        current_user.title = ""
        db.commit()
        state = _state(db, current_user)
        return TitleOut(titles=state.titles)

    title = find_title(payload.title_id)
    if title is None:
        raise HTTPException(status_code=404, detail="称号不存在")

    if title["id"] not in inventory.owned_refs(db, current_user.id, "title"):
        raise HTTPException(status_code=403, detail=f"先用金币解锁「{title['name']}」")

    current_user.title = title["id"]
    db.commit()
    state = _state(db, current_user)
    return TitleOut(
        title=state.title,
        title_name=state.title_name,
        title_emoji=state.title_emoji,
        title_color=state.title_color,
        titles=state.titles,
    )


@router.post("/use", response_model=UseOut)
def use_item(
    payload: UseIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    消耗一张道具。目前只有复活卡会走到这里（答题页答错后重答一次）。
    不做「这张卡能不能在这题用」的校验——是否该弹按钮由前端按题目状态决定。
    """
    item = find_item(payload.item_id)
    if item is None or item["kind"] != "consumable":
        raise HTTPException(status_code=404, detail="道具不存在")

    if not inventory.consume(db, current_user.id, item["id"], 1):
        db.rollback()
        raise HTTPException(status_code=400, detail=f"没有「{item['name']}」了")

    db.commit()
    stock = inventory.counts(db, current_user.id)
    return UseOut(
        message=f"已使用「{item['name']}」",
        item_id=item["id"],
        inventory=stock,
    )


@router.get("/checkin", response_model=CheckinStateOut)
def get_checkin(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """今天签没签、连了几天、断没断"""
    return CheckinStateOut(
        **checkin_state(current_user.last_checkin_date, current_user.checkin_streak)
    )


@router.post("/checkin", response_model=CheckinOut)
def do_checkin(
    payload: CheckinIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    每日签到（连签）。
    断签时如果带了 use_streak_card 且手里有续签卡，就消耗一张把连签接上，
    否则连签天数从 1 重新开始。
    """
    state = checkin_state(current_user.last_checkin_date, current_user.checkin_streak)
    if not state["can_checkin"]:
        raise HTTPException(status_code=400, detail="今天已经签过了，明天再来")

    used_card = False
    if state["broken"] and payload.use_streak_card:
        if not inventory.consume(db, current_user.id, "item:streak", 1):
            db.rollback()
            raise HTTPException(status_code=400, detail="没有续签卡了")
        used_card = True
        streak = int(current_user.checkin_streak or 0) + 1
    else:
        streak = int(state["next_streak"])

    gain, _ = checkin_reward(streak)
    current_user.coins = int(current_user.coins or 0) + gain
    current_user.checkin_streak = streak
    current_user.last_checkin_date = today_str()
    db.commit()
    db.refresh(current_user)

    message = f"连签第 {streak} 天，+{gain} 金币"
    if used_card:
        message = f"用续签卡接上了连签，第 {streak} 天，+{gain} 金币"

    return CheckinOut(
        message=message,
        coins=int(current_user.coins or 0),
        coins_gained=gain,
        streak=streak,
        used_streak_card=used_card,
        state=CheckinStateOut(
            **checkin_state(current_user.last_checkin_date, current_user.checkin_streak)
        ),
    )


@router.get("/checkin/preview", response_model=dict)
def checkin_preview():
    """连签 1~7 天各能拿多少金币，给签到弹窗画「奖励条」用"""
    return {
        "days": [
            {"day": d, "coins": checkin_reward(d)[0]} for d in range(1, 8)
        ]
    }
