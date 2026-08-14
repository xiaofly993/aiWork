"""Create a realistic demo SQLite shop database and register the connection."""

from __future__ import annotations

import random
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path

from sqlmodel import Session, select

from app.config import settings
from app.database import engine, init_db
from app.models.database import ConnectionStatus, DatabaseConnection, DatabaseType

DEMO_NAME = "demo_shop"
DEMO_DESCRIPTION = "演示电商库 · 客户 / 商品 / 订单（本地 SQLite）"


def demo_db_path() -> Path:
    data_dir = Path(settings.db_query_data_dir).expanduser()
    data_dir.mkdir(parents=True, exist_ok=True)
    return data_dir / "demo_shop.db"


def demo_db_url() -> str:
    # Absolute path URL for Windows/Unix
    path = demo_db_path().resolve().as_posix()
    return f"sqlite:///{path}"


FIRST_NAMES = [
    "陈思远", "林婉清", "王浩然", "赵一诺", "周子墨", "吴雨桐", "郑嘉怡",
    "黄明轩", "徐晓彤", "孙景行", "马清妍", "朱文博", "胡可心", "郭俊杰",
    "何佳宁", "高宇辰", "罗梦琪", "梁思成", "宋雅雯", "唐子涵", "韩立晨",
    "冯若雪", "董启明", "曹悦然", "袁知夏",
]

CITIES = [
    ("上海", "浦东新区"), ("北京", "海淀区"), ("杭州", "西湖区"),
    ("深圳", "南山区"), ("成都", "高新区"), ("广州", "天河区"),
    ("南京", "鼓楼区"), ("苏州", "工业园区"), ("武汉", "洪山区"),
    ("西安", "雁塔区"),
]

CATEGORIES = [
    (1, "数码配件", "手机壳、耳机、充电器"),
    (2, "家居生活", "收纳、香氛、小家电"),
    (3, "服饰鞋包", "基础款与通勤单品"),
    (4, "美妆护肤", "洁面、防晒、面膜"),
    (5, "食品饮料", "咖啡、茶饮、零食"),
    (6, "运动户外", "跑鞋、护具、露营"),
]

PRODUCTS = [
    (1, 1, "云感降噪耳机 Pro", "HN-AIR-PRO", 699.00, 128),
    (2, 1, "65W 氮化镓快充头", "CHG-65W", 129.00, 340),
    (3, 1, "磁吸手机壳 · 雾蓝", "CASE-M-BL", 69.00, 520),
    (4, 1, "Type-C 编织数据线 1.5m", "CABLE-15", 39.00, 880),
    (5, 1, "桌面无线充 15W", "WLS-15", 159.00, 210),
    (6, 2, "北欧香薰烛台套装", "HOME-CANDLE", 188.00, 96),
    (7, 2, "可叠放收纳盒 3件套", "BOX-3PK", 79.00, 430),
    (8, 2, "智能温控电热水壶", "KETTLE-S1", 249.00, 150),
    (9, 2, "亚麻窗帘 宽2.0m", "CURTAIN-20", 299.00, 70),
    (10, 2, "记忆棉腰靠垫", "CUSHION-M", 119.00, 260),
    (11, 3, "重磅纯棉圆领 T 恤", "TEE-HEAVY", 99.00, 640),
    (12, 3, "通勤双肩包 18L", "BAG-18L", 359.00, 180),
    (13, 3, "极简帆布托特包", "TOTE-CNVS", 189.00, 220),
    (14, 3, "轻量跑鞋 CloudStep", "SHOE-CS", 499.00, 140),
    (15, 3, "羊毛混纺开衫", "CARDIGAN-W", 429.00, 95),
    (16, 4, "氨基酸洁面乳 150ml", "CLEAN-AA", 89.00, 410),
    (17, 4, "清透防晒乳 SPF50+", "SUN-50", 128.00, 360),
    (18, 4, "积雪草舒缓面膜 10片", "MASK-CG", 109.00, 290),
    (19, 4, "维C亮肤精华 30ml", "SERUM-VC", 218.00, 175),
    (20, 4, "修护润唇膏", "LIP-BALM", 49.00, 700),
    (21, 5, "挂耳咖啡 · 耶加雪菲 10袋", "COFFEE-YG", 68.00, 450),
    (22, 5, "冷泡茶礼盒 桂花乌龙", "TEA-GH", 98.00, 230),
    (23, 5, "海盐焦糖饼干 200g", "COOKIE-SC", 36.00, 560),
    (24, 5, "有机燕麦脆 400g", "OAT-400", 45.00, 380),
    (25, 5, "气泡水混合装 12罐", "SODA-12", 59.00, 320),
    (26, 6, "竞速压缩护膝", "KNEE-PRO", 129.00, 200),
    (27, 6, "轻量折叠登山杖", "POLE-LT", 219.00, 110),
    (28, 6, "防泼水运动腰包", "WAIST-WP", 89.00, 260),
    (29, 6, "速干运动短袖", "SPORT-TEE", 119.00, 300),
    (30, 6, "露营折叠椅", "CAMP-CHAIR", 269.00, 85),
]

ORDER_STATUSES = ["pending", "paid", "shipped", "completed", "cancelled"]
PAYMENTS = ["wechat", "alipay", "card", "balance"]


def _build_demo_db(path: Path, *, force: bool = False) -> None:
    if path.exists() and not force:
        # Ensure tables exist; recreate if empty/corrupt
        conn = sqlite3.connect(path)
        try:
            tables = conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name='customers'"
            ).fetchone()
            if tables:
                count = conn.execute("SELECT COUNT(*) FROM customers").fetchone()[0]
                if count > 0:
                    conn.close()
                    return
        finally:
            conn.close()

    if path.exists():
        path.unlink()

    conn = sqlite3.connect(path)
    try:
        conn.executescript(
            """
            PRAGMA foreign_keys = ON;

            CREATE TABLE categories (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT
            );

            CREATE TABLE customers (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                phone TEXT,
                city TEXT,
                district TEXT,
                vip_level INTEGER DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE products (
                id INTEGER PRIMARY KEY,
                category_id INTEGER NOT NULL REFERENCES categories(id),
                name TEXT NOT NULL,
                sku TEXT NOT NULL UNIQUE,
                price REAL NOT NULL,
                stock INTEGER NOT NULL,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE orders (
                id INTEGER PRIMARY KEY,
                order_no TEXT NOT NULL UNIQUE,
                customer_id INTEGER NOT NULL REFERENCES customers(id),
                status TEXT NOT NULL,
                payment_method TEXT,
                total_amount REAL NOT NULL,
                shipping_city TEXT,
                created_at TEXT NOT NULL,
                paid_at TEXT
            );

            CREATE TABLE order_items (
                id INTEGER PRIMARY KEY,
                order_id INTEGER NOT NULL REFERENCES orders(id),
                product_id INTEGER NOT NULL REFERENCES products(id),
                quantity INTEGER NOT NULL,
                unit_price REAL NOT NULL,
                discount REAL NOT NULL DEFAULT 0
            );

            CREATE TABLE reviews (
                id INTEGER PRIMARY KEY,
                product_id INTEGER NOT NULL REFERENCES products(id),
                customer_id INTEGER NOT NULL REFERENCES customers(id),
                rating INTEGER NOT NULL,
                content TEXT,
                created_at TEXT NOT NULL
            );

            CREATE VIEW v_sales_daily AS
            SELECT
                substr(created_at, 1, 10) AS order_date,
                COUNT(*) AS order_count,
                ROUND(SUM(total_amount), 2) AS gmv
            FROM orders
            WHERE status != 'cancelled'
            GROUP BY substr(created_at, 1, 10);
            """
        )

        conn.executemany(
            "INSERT INTO categories (id, name, description) VALUES (?, ?, ?)",
            CATEGORIES,
        )

        base = datetime(2025, 11, 1, 10, 0, 0)
        customers = []
        for i, name in enumerate(FIRST_NAMES, start=1):
            city, district = CITIES[(i - 1) % len(CITIES)]
            email = f"user{i:02d}@example.com"
            phone = f"1{random.randint(30, 89)}{random.randint(10000000, 99999999)}"
            vip = random.choices([0, 1, 2, 3], weights=[50, 30, 15, 5])[0]
            created = base + timedelta(days=i * 2, hours=i % 7)
            customers.append(
                (i, name, email, phone, city, district, vip, created.isoformat(sep=" "))
            )
        conn.executemany(
            """
            INSERT INTO customers
            (id, name, email, phone, city, district, vip_level, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            customers,
        )

        products = []
        for pid, cat, name, sku, price, stock in PRODUCTS:
            created = base + timedelta(days=pid, hours=3)
            products.append(
                (
                    pid,
                    cat,
                    name,
                    sku,
                    price,
                    stock,
                    1 if stock > 20 else 1,
                    created.isoformat(sep=" "),
                )
            )
        conn.executemany(
            """
            INSERT INTO products
            (id, category_id, name, sku, price, stock, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            products,
        )

        orders = []
        items = []
        item_id = 1
        rng = random.Random(42)

        for oid in range(1, 61):
            customer_id = rng.randint(1, len(customers))
            status = rng.choices(ORDER_STATUSES, weights=[8, 22, 25, 35, 10])[0]
            payment = rng.choice(PAYMENTS) if status != "pending" else None
            city = customers[customer_id - 1][4]
            created = base + timedelta(days=rng.randint(20, 250), hours=rng.randint(8, 22), minutes=rng.randint(0, 59))
            paid_at = None
            if status in {"paid", "shipped", "completed"}:
                paid_at = (created + timedelta(minutes=rng.randint(3, 90))).isoformat(sep=" ")

            line_count = rng.randint(1, 4)
            total = 0.0
            chosen_products = rng.sample(range(1, len(PRODUCTS) + 1), k=line_count)
            for product_id in chosen_products:
                qty = rng.randint(1, 3)
                unit = PRODUCTS[product_id - 1][4]
                discount = round(unit * qty * rng.choice([0, 0, 0, 0.05, 0.1]), 2)
                line_total = round(unit * qty - discount, 2)
                total += line_total
                items.append((item_id, oid, product_id, qty, unit, discount))
                item_id += 1

            if status == "cancelled":
                total = round(total, 2)
            order_no = f"SO{created.strftime('%Y%m%d')}{oid:04d}"
            orders.append(
                (
                    oid,
                    order_no,
                    customer_id,
                    status,
                    payment,
                    round(total, 2),
                    city,
                    created.isoformat(sep=" "),
                    paid_at,
                )
            )

        conn.executemany(
            """
            INSERT INTO orders
            (id, order_no, customer_id, status, payment_method, total_amount, shipping_city, created_at, paid_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            orders,
        )
        conn.executemany(
            """
            INSERT INTO order_items
            (id, order_id, product_id, quantity, unit_price, discount)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            items,
        )

        review_texts = [
            "物流很快，包装也仔细，会回购。",
            "质感比预期好，颜色很正。",
            "性价比不错，日常够用。",
            "有轻微异味，晾两天就好了。",
            "客服回复及时，退换无忧。",
            "尺寸合适，做工扎实。",
            "续航一般，其他都满意。",
            "味道清爽，不油腻。",
        ]
        reviews = []
        for rid in range(1, 36):
            product_id = rng.randint(1, len(PRODUCTS))
            customer_id = rng.randint(1, len(customers))
            rating = rng.choices([3, 4, 5], weights=[15, 35, 50])[0]
            created = base + timedelta(days=rng.randint(40, 260))
            reviews.append(
                (
                    rid,
                    product_id,
                    customer_id,
                    rating,
                    rng.choice(review_texts),
                    created.isoformat(sep=" "),
                )
            )
        conn.executemany(
            """
            INSERT INTO reviews
            (id, product_id, customer_id, rating, content, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            reviews,
        )

        conn.commit()
    finally:
        conn.close()


def ensure_demo_connection(*, force_rebuild: bool = False) -> str:
    """Ensure demo SQLite DB and connection row exist. Returns connection name."""
    init_db()
    path = demo_db_path()
    _build_demo_db(path, force=force_rebuild)
    url = demo_db_url()

    with Session(engine) as session:
        existing = session.exec(
            select(DatabaseConnection).where(DatabaseConnection.name == DEMO_NAME)
        ).first()
        now = datetime.utcnow()
        if existing:
            existing.url = url
            existing.db_type = DatabaseType.SQLITE
            existing.description = DEMO_DESCRIPTION
            existing.status = ConnectionStatus.ACTIVE
            existing.updated_at = now
            existing.last_connected_at = now
            session.add(existing)
        else:
            session.add(
                DatabaseConnection(
                    name=DEMO_NAME,
                    url=url,
                    db_type=DatabaseType.SQLITE,
                    description=DEMO_DESCRIPTION,
                    status=ConnectionStatus.ACTIVE,
                    last_connected_at=now,
                )
            )
        session.commit()

    return DEMO_NAME


if __name__ == "__main__":
    name = ensure_demo_connection(force_rebuild=True)
    print(f"Demo database ready: {name}")
    print(f"URL: {demo_db_url()}")
