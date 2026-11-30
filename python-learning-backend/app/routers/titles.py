from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core import inventory
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.titles import find_title, title_state
from app.models.user import User
from app.schemas.titles import TitleEquipIn, TitlesOut

router = APIRouter(prefix="/titles", tags=["titles"])


def _payload(db: Session, user: User) -> TitlesOut:
    owned = inventory.owned_refs(db, user.id, "title")
    items = title_state(owned, user.title)
    wearing = find_title(user.title)
    return TitlesOut(
        equipped=wearing["id"] if wearing else "",
        equipped_name=wearing["name"] if wearing else "",
        equipped_emoji=wearing["emoji"] if wearing else "",
        owned_count=sum(1 for item in items if item["owned"]),
        total=len(items),
        items=items,
    )


@router.get("", response_model=TitlesOut)
def list_titles(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    称号图鉴：全部称号 + 是否拥有 / 是否佩戴 / 怎么获得。
    称号来源有三处（商店买、徽章奖励、任务里程碑），这里统一列出来，
    前端按 source 分标签即可，不用自己判断能不能买。
    """
    return _payload(db, current_user)


@router.post("/equip", response_model=TitlesOut)
def equip_title(
    payload: TitleEquipIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    佩戴称号；title_id 传空串表示摘下。
    只能戴已经拥有的——后端校验，避免前端改参数直接挂上金徽章称号。
    """
    title_id = (payload.title_id or "").strip()

    if title_id:
        title = find_title(title_id)
        if title is None:
            raise HTTPException(status_code=404, detail="称号不存在")
        owned = inventory.owned_refs(db, current_user.id, "title")
        if title_id not in owned:
            raise HTTPException(status_code=403, detail=f"还没有「{title['name']}」这个称号")

    current_user.title = title_id
    db.commit()
    db.refresh(current_user)
    return _payload(db, current_user)
