"""
发金币（测试用）

默认发给小程序用的那个 mock 账号（openid = mock_dev_demo_user_001），
发 1000 枚，方便把商店里的东西挨个买一遍。

用法：
    python scripts/grant_coins.py                    # 默认 1000 枚
    python scripts/grant_coins.py --amount 50        # 改数量
    python scripts/grant_coins.py --openid xxx       # 换账号
    python scripts/grant_coins.py --all-demo         # 所有 demo_* 账号各发一份
"""

import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.database import SessionLocal  # noqa: E402
from app.init_db import ensure_schema, init_db  # noqa: E402
from app.models.user import User  # noqa: E402

DEFAULT_OPENID = "mock_dev_demo_user_001"


def main():
    parser = argparse.ArgumentParser(description="给用户发金币")
    parser.add_argument("--openid", default=DEFAULT_OPENID, help="用户 openid")
    parser.add_argument("--amount", type=int, default=1000, help="发放数量")
    parser.add_argument("--all-demo", action="store_true", help="给所有 demo_* 账号各发一份")
    args = parser.parse_args()

    # 先补齐表/字段，避免在旧库上直接写 coins 报 no such column
    init_db()
    ensure_schema()

    db = SessionLocal()
    try:
        if args.all_demo:
            users = db.query(User).filter(User.openid.like("demo_%")).all()
        else:
            users = db.query(User).filter(User.openid == args.openid).all()

        if not users:
            print(f"没找到用户：{args.openid}")
            return

        for user in users:
            before = int(user.coins or 0)
            user.coins = before + args.amount
            print(
                f"#{user.id} {user.nickname or user.openid}: "
                f"{before} → {user.coins} (+{args.amount})"
            )

        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    main()
