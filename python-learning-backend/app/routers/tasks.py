from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core import activity, daily, group_task, inventory
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.leveling import level_progress
from app.models.achievement import DailyClaim
from app.models.user import User
from app.schemas.tasks import (
    ClaimOut,
    DailyTaskOut,
    GroupClaimIn,
    GroupClaimOut,
    GroupMemberOut,
    GroupTaskOut,
    MilestoneOut,
    TasksOut,
)

router = APIRouter(prefix="/tasks", tags=["tasks"])


def _owned_items(db: Session, user_id: int) -> dict[str, set[str]]:
    return {
        "frame": inventory.owned_refs(db, user_id, "frame"),
        "skin": inventory.owned_refs(db, user_id, "skin"),
        "title": inventory.owned_refs(db, user_id, "title"),
    }


def _milestone_owned(items: dict[str, set[str]]) -> set[str]:
    """里程碑的 ref 不会跨类型重名，合成一个集合判断「到手没有」"""
    return set().union(*items.values()) if items else set()


def _group_payload(db: Session, user: User, day) -> GroupTaskOut:
    group_name = group_task.group_name_of(user)
    if not group_name:
        return GroupTaskOut(
            in_group=False,
            daily_coins=group_task.GROUP_DAILY_COINS,
            weekly_coins=group_task.GROUP_WEEKLY_COINS,
            weekly_exp=group_task.GROUP_WEEKLY_EXP,
            weekly_need_days=group_task.WEEKLY_NEED_DAYS,
            hint="还没有加入学习小组，加入后可以和队友一起拿奖励",
        )

    members = group_task.members_of(db, group_name)
    daily_states = group_task.daily_member_states(db, members, day)
    weekly_states = group_task.weekly_member_states(
        db, members, activity.week_start(day)
    )

    daily_ready = group_task.all_finished(daily_states)
    weekly_ready = group_task.all_finished(weekly_states)
    daily_claimed = group_task.claimed(
        db, user.id, "group_daily", day.isoformat()
    )
    weekly_claimed = group_task.claimed(
        db, user.id, "group_weekly", group_task.week_key(activity.week_start(day))
    )

    # 一句人话说明「为什么现在还领不到」
    if daily_ready and not daily_claimed:
        hint = "全组今日任务都完成了，可以领奖"
    elif daily_claimed:
        hint = "今天的小组奖励已领取，明天再来"
    else:
        left = sum(1 for s in daily_states if not s["finished"])
        hint = f"还有 {left} 位队友没完成今天的任务"

    return GroupTaskOut(
        group_name=group_name,
        in_group=True,
        member_count=len(members),
        daily_members=[GroupMemberOut(**s) for s in daily_states],
        weekly_members=[GroupMemberOut(**s) for s in weekly_states],
        daily_ready=daily_ready,
        weekly_ready=weekly_ready,
        daily_claimed=daily_claimed,
        weekly_claimed=weekly_claimed,
        daily_coins=group_task.GROUP_DAILY_COINS,
        weekly_coins=group_task.GROUP_WEEKLY_COINS,
        weekly_exp=group_task.GROUP_WEEKLY_EXP,
        weekly_need_days=group_task.WEEKLY_NEED_DAYS,
        hint=hint,
    )


@router.get("", response_model=TasksOut)
def get_tasks(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    每日任务 + 里程碑 + 小组共同任务，一次给全。
    任务进度是实时算的（activity.daily_metrics），只有「领没领」落库，
    所以重复进入页面、刷新都不会出现进度错乱。
    """
    day = activity.today()
    metrics = activity.daily_metrics(db, current_user.id, day)
    tasks = daily.task_state(metrics)
    done = daily.done_count(tasks)
    claimed_today = daily.claimed_today(db, current_user.id, day)
    days_total = len(daily.claimed_days(db, current_user.id))
    items = _owned_items(db, current_user.id)
    milestones = daily.milestone_state(days_total, _milestone_owned(items))

    return TasksOut(
        day=day.isoformat(),
        coins=daily.DAILY_COINS,
        exp=daily.DAILY_EXP,
        tasks=[DailyTaskOut(**t) for t in tasks],
        done_count=done,
        need=daily.DAILY_NEED,
        can_claim=(done >= daily.DAILY_NEED and not claimed_today),
        claimed_today=claimed_today,
        days_total=days_total,
        milestones=[MilestoneOut(**m) for m in milestones],
        group=_group_payload(db, current_user, day),
    )


@router.post("/claim", response_model=ClaimOut)
def claim_daily(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """领每日奖励：金币 + 经验；累计天数到点会自动发里程碑奖励"""
    day = activity.today()
    if daily.claimed_today(db, current_user.id, day):
        raise HTTPException(status_code=400, detail="今天的奖励已经领过了")

    metrics = activity.daily_metrics(db, current_user.id, day)
    done = daily.done_count(daily.task_state(metrics))
    if done < daily.DAILY_NEED:
        raise HTTPException(
            status_code=400,
            detail=f"再完成 {daily.DAILY_NEED - done} 项就能领奖了",
        )

    current_user.coins = int(current_user.coins or 0) + daily.DAILY_COINS
    current_user.exp = int(current_user.exp or 0) + daily.DAILY_EXP
    db.add(
        DailyClaim(
            user_id=current_user.id,
            day=day.isoformat(),
            kind="daily",
            coins=daily.DAILY_COINS,
            exp=daily.DAILY_EXP,
        )
    )
    # 先 flush，让下面的「累计天数」能查到刚写的这条
    db.flush()

    days_total = len(daily.claimed_days(db, current_user.id))
    items = _owned_items(db, current_user.id)
    granted = daily.grant_milestones(
        db, current_user.id, days_total, items
    )
    db.commit()
    db.refresh(current_user)

    return ClaimOut(
        coins=daily.DAILY_COINS,
        exp=daily.DAILY_EXP,
        coins_total=int(current_user.coins or 0),
        exp_total=int(current_user.exp or 0),
        level=level_progress(current_user.exp or 0)["level"],
        days_total=days_total,
        granted=[
            MilestoneOut(
                days=m["days"],
                kind=m["kind"],
                ref=m["ref"],
                name=m["name"],
                emoji=m["emoji"],
                label=m["label"],
                current=m["days"],
                percent=100,
                earned=True,
                reached=True,
            )
            for m in granted
        ],
    )


@router.post("/group/claim", response_model=GroupClaimOut)
def claim_group(
    payload: GroupClaimIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    领小组奖励。前置条件：自己在组里、全组成员都达成、自己没有领过。
    不满足时把「谁没完成」说清楚（错误文案里带名字），方便去催人。
    """
    day = activity.today()
    group_name = group_task.group_name_of(current_user)
    if not group_name:
        raise HTTPException(status_code=400, detail="还没有加入学习小组")

    members = group_task.members_of(db, group_name)
    week_start = activity.week_start(day)

    if payload.kind == "daily":
        states = group_task.daily_member_states(db, members, day)
        key = day.isoformat()
        claim_kind = "group_daily"
        coins, exp = group_task.GROUP_DAILY_COINS, 0
        label = "今天的小组任务"
    else:
        states = group_task.weekly_member_states(db, members, week_start)
        key = group_task.week_key(week_start)
        claim_kind = "group_weekly"
        coins, exp = group_task.GROUP_WEEKLY_COINS, group_task.GROUP_WEEKLY_EXP
        label = "本周的小组任务"

    if group_task.claimed(db, current_user.id, claim_kind, key):
        raise HTTPException(status_code=400, detail=f"{label}奖励已经领过了")

    if not group_task.all_finished(states):
        waiting = [s["nickname"] for s in states if not s["finished"]]
        raise HTTPException(
            status_code=400,
            detail=f"{label}还没达成，等一等：{'、'.join(waiting[:3])}",
        )

    current_user.coins = int(current_user.coins or 0) + coins
    current_user.exp = int(current_user.exp or 0) + exp
    db.add(
        DailyClaim(
            user_id=current_user.id,
            day=key,
            kind=claim_kind,
            coins=coins,
            exp=exp,
        )
    )
    db.commit()
    db.refresh(current_user)

    return GroupClaimOut(
        kind=payload.kind,
        coins=coins,
        exp=exp,
        coins_total=int(current_user.coins or 0),
        exp_total=int(current_user.exp or 0),
        message=f"{label}奖励到手：+{coins} 金币" + (f" · +{exp} EXP" if exp else ""),
    )
