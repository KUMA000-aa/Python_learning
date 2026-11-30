"""
小组共同任务的演示数据（只跑一次，改了演示账号，不动真实内容）

背景：小组任务要求「组内每人当天完成 3 项每日任务」，
而种子数据里的队友（阿伟 / 小雨 / 老陈）是静态假人，永远不会自己答题，
所以第一次打开小组任务必然是「还有 3 位队友没完成」，看不到领奖效果。

这个脚本做三件事：
1) 把测试号（id=1）放进「变量小分队」，否则它没有小组；
2) 给队友补上今天的答题记录：昨天故意答错一题、今天整关答对，
   于是「作答 5 题 / 答对 5 题 / 订正 1 题 / 一次三星 / 完整一关」全部达成；
3) 给队友补上本周前 5 天的每日领奖记录，让「每周小组任务」也可领。

注意：这些是演示数据，第二天想再演示需要重新跑一次脚本。
用法：python scripts/seed_group_demo.py
"""

import os
import sys
from datetime import timedelta

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(BASE_DIR)
sys.path.insert(0, BASE_DIR)

from app.core import activity  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.models.achievement import DailyClaim  # noqa: E402
from app.models.answer import AnswerRecord  # noqa: E402
from app.models.question import Question  # noqa: E402
from app.models.user import User  # noqa: E402

DEMO_GROUP = "变量小分队"
TEST_USER_ID = 1


def main():
    db = SessionLocal()
    try:
        me = db.query(User).filter(User.id == TEST_USER_ID).first()
        if me is None:
            print("找不到测试账号（id=1）")
            return
        if not (me.group_name or "").strip():
            me.group_name = DEMO_GROUP
            db.commit()
            print(f"测试账号已加入「{DEMO_GROUP}」")

        members = (
            db.query(User)
            .filter(User.group_name == DEMO_GROUP, User.id != TEST_USER_ID)
            .order_by(User.id)
            .all()
        )
        if not members:
            print("小组里没有其他演示成员，跳过")
            return

        today = activity.today()
        start, _end = activity.day_bounds(today)
        yesterday_start, _ = activity.day_bounds(today - timedelta(days=1))
        week_start = activity.week_start(today)

        # 第 1 关的 6 道题：昨天故意答错第一题，今天整关全对
        questions = (
            db.query(Question)
            .filter(Question.level_id == 1)
            .order_by(Question.order_index)
            .all()
        )
        if not questions:
            print("第 1 关没有题目，先跑 seed")
            return

        added_records = 0
        added_claims = 0

        for index, member in enumerate(members):
            has_today = (
                db.query(AnswerRecord)
                .filter(
                    AnswerRecord.user_id == member.id,
                    AnswerRecord.answered_at >= start,
                )
                .first()
            )
            if has_today:
                print(f"  {member.nickname or member.id} 今天已有记录，跳过答题数据")
            else:
                # 昨天错一题（制造「订正」的场景）
                db.add(
                    AnswerRecord(
                        user_id=member.id,
                        question_id=questions[0].id,
                        level_id=1,
                        user_answer="A",
                        is_correct=False,
                        duration_ms=8000,
                        answered_at=yesterday_start + timedelta(hours=2),
                    )
                )
                # 今天整关全对（错题也答对了）
                for offset, question in enumerate(questions):
                    db.add(
                        AnswerRecord(
                            user_id=member.id,
                            question_id=question.id,
                            level_id=1,
                            user_answer="A",
                            is_correct=True,
                            duration_ms=6000,
                            answered_at=start
                            + timedelta(minutes=30 + offset * 2 + index),
                        )
                    )
                    added_records += 1

            # 本周前 5 天的每日领奖记录（每周小组任务用）
            for back in range(1, 6):
                day = week_start + timedelta(days=back - 1)
                if day >= today:
                    continue
                exists = (
                    db.query(DailyClaim)
                    .filter(
                        DailyClaim.user_id == member.id,
                        DailyClaim.kind == "daily",
                        DailyClaim.day == day.isoformat(),
                    )
                    .first()
                )
                if exists:
                    continue
                db.add(
                    DailyClaim(
                        user_id=member.id,
                        day=day.isoformat(),
                        kind="daily",
                        coins=8,
                        exp=40,
                    )
                )
                added_claims += 1

        db.commit()
        print(f"队友 {len(members)} 人：补答题记录 {added_records} 条、领奖记录 {added_claims} 条")
        print("现在打开「任务」页应该能看到小组全员达成")
    finally:
        db.close()


if __name__ == "__main__":
    main()
