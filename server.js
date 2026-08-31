require("dotenv").config();

const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");
const Razorpay = require("razorpay");
const crypto = require("crypto");
const path = require("path");

const app = express();

const PORT = Number(process.env.PORT) || 3000;

const FREE_CREDITS = 50;
const PREMIUM_PRICE = 5000; // ₹50 in paise
const PREMIUM_CREDITS = 100;


/* =========================
   DATABASE
========================= */

const db = new Database("database.sqlite");

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    free_calculations INTEGER NOT NULL DEFAULT 50,
    premium_calculations INTEGER NOT NULL DEFAULT 0,
    premium INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    razorpay_order_id TEXT UNIQUE NOT NULL,
    amount INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'created',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY(user_id)
        REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    razorpay_order_id TEXT UNIQUE NOT NULL,
    razorpay_payment_id TEXT UNIQUE NOT NULL,
    amount INTEGER NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY(user_id)
        REFERENCES users(id)
);
`);


/* =========================
   RAZORPAY
========================= */

let razorpay = null;

if (
    process.env.RAZORPAY_KEY_ID &&
    process.env.RAZORPAY_KEY_SECRET
) {
    razorpay = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET
    });
}


/* =========================
   MIDDLEWARE
========================= */

app.use(express.json());

app.use(
    session({
        secret:
            process.env.SESSION_SECRET ||
            "temporary-development-secret",

        resave: false,

        saveUninitialized: false,

        cookie: {
            httpOnly: true,
            sameSite: "lax",
            secure:
                process.env.NODE_ENV === "production",
            maxAge: 1000 * 60 * 60 * 24 * 7
        }
    })
);

app.use(
    express.static(
        path.join(__dirname, "public")
    )
);


/* =========================
   HELPERS
========================= */

function getUser(userId) {
    return db.prepare(`
        SELECT
            id,
            email,
            free_calculations,
            premium_calculations,
            premium,
            created_at
        FROM users
        WHERE id = ?
    `).get(userId);
}


function requireLogin(req, res, next) {

    if (!req.session.userId) {
        return res.status(401).json({
            success: false,
            message: "Please login first"
        });
    }

    next();
}


/* =========================
   REGISTER
========================= */

app.post("/api/register", async (req, res) => {

    try {

        const email =
            String(req.body.email || "")
                .trim()
                .toLowerCase();

        const password =
            String(req.body.password || "");

        if (
            !email ||
            !email.includes("@")
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid email डालें"
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message:
                    "Password कम से कम 8 characters का होना चाहिए"
            });
        }

        const existing =
            db.prepare(`
                SELECT id
                FROM users
                WHERE email = ?
            `).get(email);

        if (existing) {
            return res.status(409).json({
                success: false,
                message:
                    "यह email पहले से registered है"
            });
        }

        const passwordHash =
            await bcrypt.hash(password, 12);

        const result =
            db.prepare(`
                INSERT INTO users
                (
                    email,
                    password_hash,
                    free_calculations
                )
                VALUES (?, ?, ?)
            `).run(
                email,
                passwordHash,
                FREE_CREDITS
            );

        req.session.userId =
            Number(result.lastInsertRowid);

        res.json({
            success: true,
            user: getUser(req.session.userId)
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Registration failed"
        });
    }
});


/* =========================
   LOGIN
========================= */

app.post("/api/login", async (req, res) => {

    try {

        const email =
            String(req.body.email || "")
                .trim()
                .toLowerCase();

        const password =
            String(req.body.password || "");

        const user =
            db.prepare(`
                SELECT *
                FROM users
                WHERE email = ?
            `).get(email);

        if (!user) {
            return res.status(401).json({
                success: false,
                message:
                    "Email या password गलत है"
            });
        }

        const valid =
            await bcrypt.compare(
                password,
                user.password_hash
            );

        if (!valid) {
            return res.status(401).json({
                success: false,
                message:
                    "Email या password गलत है"
            });
        }

        req.session.userId = user.id;

        res.json({
            success: true,
            user: getUser(user.id)
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Login failed"
        });
    }
});


/* =========================
   LOGOUT
========================= */

app.post("/api/logout", (req, res) => {

    req.session.destroy(() => {

        res.json({
            success: true
        });

    });
});


/* =========================
   CURRENT USER
========================= */

app.get(
    "/api/me",
    requireLogin,
    (req, res) => {

        const user =
            getUser(req.session.userId);

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User not found"
            });
        }

        res.json({
            success: true,
            user
        });
    }
);


/* =========================
   CALCULATOR
========================= */

app.post(
    "/api/calculate",
    requireLogin,
    (req, res) => {

        try {

            const userId =
                req.session.userId;

            const func =
                String(
                    req.body.function || ""
                );

            const angle =
                Number(req.body.angle);

            const allowedFunctions = [
                "sin",
                "cos",
                "tan",
                "cot",
                "sec",
                "cosec"
            ];

            if (
                !allowedFunctions.includes(func)
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid function"
                });
            }

            if (!Number.isFinite(angle)) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid angle"
                });
            }

            const user =
                getUser(userId);

            if (!user) {
                return res.status(401).json({
                    success: false,
                    message:
                        "User not found"
                });
            }


            /*
             * Premium credits are used first.
             * When they reach zero, free credits
             * can still be used if available.
             */

            let usingPremium = false;

            if (user.premium_calculations > 0) {
                usingPremium = true;
            }

            const available =
                usingPremium
                    ? user.premium_calculations
                    : user.free_calculations;

            if (available <= 0) {
                return res.status(402).json({
                    success: false,
                    message:
                        "No calculations remaining"
                });
            }


            const radians =
                angle * Math.PI / 180;

            let value;


            switch (func) {

                case "sin":
                    value = Math.sin(radians);
                    break;

                case "cos":
                    value = Math.cos(radians);
                    break;

                case "tan":
                    value = Math.tan(radians);
                    break;

                case "cot":
                    value =
                        1 / Math.tan(radians);
                    break;

                case "sec":
                    value =
                        1 / Math.cos(radians);
                    break;

                case "cosec":
                    value =
                        1 / Math.sin(radians);
                    break;
            }


            /*
             * Deduct exactly one credit.
             */

            if (usingPremium) {

                db.prepare(`
                    UPDATE users
                    SET premium_calculations =
                        premium_calculations - 1
                    WHERE id = ?
                    AND premium_calculations > 0
                `).run(userId);

            } else {

                db.prepare(`
                    UPDATE users
                    SET free_calculations =
                        free_calculations - 1
                    WHERE id = ?
                    AND free_calculations > 0
                `).run(userId);
            }


            const updatedUser =
                getUser(userId);


            res.json({
                success: true,

                result:
                    Number.isFinite(value)
                        ? Number(value.toFixed(6))
                        : null,

                user: updatedUser
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                success: false,
                message:
                    "Calculation failed"
            });
        }
    }
);


/* =========================
   CREATE RAZORPAY ORDER
========================= */

app.post(
    "/api/create-order",
    requireLogin,
    async (req, res) => {

        try {

            if (!razorpay) {
                return res.status(503).json({
                    success: false,
                    message:
                        "Payment system अभी configured नहीं है"
                });
            }

            const userId =
                req.session.userId;

            const receipt =
                "premium_" +
                userId +
                "_" +
                Date.now();

            const order =
                await razorpay.orders.create({

                    amount:
                        PREMIUM_PRICE,

                    currency:
                        "INR",

                    receipt:

                        receipt,

                    notes: {
                        user_id:
                            String(userId),

                        plan:
                            "100_calculations"
                    }
                });


            db.prepare(`
                INSERT INTO orders
                (
                    user_id,
                    razorpay_order_id,
                    amount,
                    status
                )
                VALUES (?, ?, ?, ?)
            `).run(
                userId,
                order.id,
                order.amount,
                "created"
            );


            res.json({

                success: true,

                keyId:
                    process.env.RAZORPAY_KEY_ID,

                orderId:
                    order.id,

                amount:
                    order.amount,

                currency:
                    order.currency
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                success: false,
                message:
                    "Payment order create नहीं हो सका"
            });
        }
    }
);


/* =========================
   VERIFY PAYMENT
========================= */

app.post(
    "/api/verify-payment",
    requireLogin,
    (req, res) => {

        try {

            const userId =
                req.session.userId;

            const {
                razorpay_order_id,
                razorpay_payment_id,
                razorpay_signature
            } = req.body;


            if (
                !razorpay_order_id ||
                !razorpay_payment_id ||
                !razorpay_signature
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Payment data missing"
                });
            }


            const order =
                db.prepare(`
                    SELECT *
                    FROM orders
                    WHERE razorpay_order_id = ?
                    AND user_id = ?
                `).get(
                    razorpay_order_id,
                    userId
                );


            if (!order) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid order"
                });
            }


            if (order.status === "paid") {

                return res.json({
                    success: true,
                    user:
                        getUser(userId)
                });
            }


            const generatedSignature =
                crypto
                    .createHmac(
                        "sha256",
                        process.env
                            .RAZORPAY_KEY_SECRET
                    )
                    .update(
                        razorpay_order_id +
                        "|" +
                        razorpay_payment_id
                    )
                    .digest("hex");


            const received =
                Buffer.from(
                    razorpay_signature,
                    "utf8"
                );

            const expected =
                Buffer.from(
                    generatedSignature,
                    "utf8"
                );


            if (
                received.length !==
                expected.length
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid payment signature"
                });
            }


            if (
                !crypto.timingSafeEqual(
                    received,
                    expected
                )
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid payment signature"
                });
            }


            /*
             * Payment + credits update
             * happen inside one transaction.
             */

            const transaction =
                db.transaction(() => {

                    const existing =
                        db.prepare(`
                            SELECT id
                            FROM payments
                            WHERE razorpay_payment_id = ?
                        `).get(
                            razorpay_payment_id
                        );

                    if (existing) {
                        return;
                    }


                    db.prepare(`
                        INSERT INTO payments
                        (
                            user_id,
                            razorpay_order_id,
                            razorpay_payment_id,
                            amount,
                            status
                        )
                        VALUES (?, ?, ?, ?, ?)
                    `).run(
                        userId,
                        razorpay_order_id,
                        razorpay_payment_id,
                        order.amount,
                        "verified"
                    );


                    db.prepare(`
                        UPDATE orders
                        SET status = 'paid'
                        WHERE razorpay_order_id = ?
                    `).run(
                        razorpay_order_id
                    );


                    /*
                     * Add another 100 credits.
                     *
                     * This means the user can buy
                     * the ₹50 plan again later.
                     */

                    db.prepare(`
                        UPDATE users
                        SET
                            premium = 1,
                            premium_calculations =
                                premium_calculations + ?
                        WHERE id = ?
                    `).run(
                        PREMIUM_CREDITS,
                        userId
                    );

                });


            transaction();


            res.json({

                success: true,

                message:
                    "Premium activated",

                user:
                    getUser(userId)
            });

        } catch (error) {

            console.error(error);

            res.status(500).json({
                success: false,
                message:
                    "Payment verification failed"
            });
        }
    }
);


/* =========================
   WEBSITE
========================= */

app.get("*", (req, res) => {

    res.sendFile(
        path.join(
            __dirname,
            "public",
            "index.html"
        )
    );
});


/* =========================
   START
========================= */

app.listen(PORT, () => {

    console.log(
        "================================"
    );

    console.log(
        "Trigonometry Student Solver"
    );

    console.log(
        `Server running on port ${PORT}`
    );

    console.log(
        "================================"
    );
});
