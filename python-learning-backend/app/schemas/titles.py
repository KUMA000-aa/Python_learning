from pydantic import BaseModel


class TitleItemOut(BaseModel):
    """一个称号 + 这个用户的状态"""

    id: str
    name: str
    emoji: str
    color: str
    desc: str
    source: str          # shop / achievement / task
    source_name: str     # 兑换商店 / 成就徽章 / 每日任务
    hint: str            # 还没拿到时怎么拿（已拥有为「已拥有」）
    owned: bool
    equipped: bool
    buyable: bool        # 商店能买（只有 shop 来源为真）


class TitleEquipIn(BaseModel):
    title_id: str = ""   # 空串表示摘下称号


class TitlesOut(BaseModel):
    equipped: str
    equipped_name: str = ""
    equipped_emoji: str = ""
    owned_count: int
    total: int
    items: list[TitleItemOut]
