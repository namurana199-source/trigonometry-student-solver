require("dotenv").config();

const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

/*
====================================================
IN-MEMORY USERS
====================================================

इस version में database नहीं है।

ध्यान:
Server restart होने पर registered users
और passwords हट जाएंगे।

अगर बाद में permanent login चाहिए,
तब database जोड़ सकते हैं।
====================================================
*/

const users = new Map();

let nextUserId = 1;


/*
====================================================
MIDDLEWARE
====================================================
*/

app.use(express.json());

app.use(
    session({
        secret:
            process.env.SESSION_SECRET ||
            "change-this-secret-in-production",

        resave: false,

        saveUninitialized: false,

        cookie: {
            httpOnly: true,

            sameSite: "lax",

            secure:
                process.env.NODE_ENV === "production",

            maxAge:
                1000 *
                60 *
                60 *
                24 *
                7
        }
    })
);


/*
====================================================
STATIC WEBSITE
====================================================
*/

app.use(
    express.static(
        path.join(__dirname, "public")
    )
);


/*
====================================================
HELPERS
====================================================
*/

function getUser(userId) {

    for (const user of users.values()) {

        if (user.id === userId) {

            return {
                id: user.id,
                email: user.email,
                created_at: user.created_at
            };
        }
    }

    return null;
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


/*
====================================================
REGISTER
====================================================
*/

app.post(
    "/api/register",
    async (req, res) => {

        try {

            const email =
                String(
                    req.body.email || ""
                )
                .trim()
                .toLowerCase();

            const password =
                String(
                    req.body.password || ""
                );


            if (
                !email ||
                !email.includes("@")
            ) {

                return res.status(400).json({

                    success: false,

                    message:
                        "Valid email डालें"
                });
            }


            if (password.length < 8) {

                return res.status(400).json({

                    success: false,

                    message:
                        "Password कम से कम 8 characters का होना चाहिए"
                });
            }


            if (users.has(email)) {

                return res.status(409).json({

                    success: false,

                    message:
                        "यह email पहले से registered है"
                });
            }


            const passwordHash =
                await bcrypt.hash(
                    password,
                    12
                );


            const user = {

                id: nextUserId++,

                email: email,

                password_hash:
                    passwordHash,

                created_at:
                    new Date().toISOString()
            };


            users.set(
                email,
                user
            );


            req.session.userId =
                user.id;


            res.json({

                success: true,

                user:
                    getUser(user.id)
            });


        } catch (error) {

            console.error(
                "Register error:",
                error
            );

            res.status(500).json({

                success: false,

                message:
                    "Registration failed"
            });
        }
    }
);


/*
====================================================
LOGIN
====================================================
*/

app.post(
    "/api/login",
    async (req, res) => {

        try {

            const email =
                String(
                    req.body.email || ""
                )
                .trim()
                .toLowerCase();

            const password =
                String(
                    req.body.password || ""
                );


            const user =
                users.get(email);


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


            req.session.userId =
                user.id;


            res.json({

                success: true,

                user:
                    getUser(user.id)
            });


        } catch (error) {

            console.error(
                "Login error:",
                error
            );

            res.status(500).json({

                success: false,

                message:
                    "Login failed"
            });
        }
    }
);


/*
====================================================
LOGOUT
====================================================
*/

app.post(
    "/api/logout",
    (req, res) => {

        req.session.destroy(
            () => {

                res.json({
                    success: true
                });

            }
        );
    }
);


/*
====================================================
CURRENT USER
====================================================
*/

app.get(
    "/api/me",
    requireLogin,
    (req, res) => {

        const user =
            getUser(
                req.session.userId
            );


        if (!user) {

            return res.status(401).json({

                success: false,

                message:
                    "User not found"
            });
        }


        res.json({

            success: true,

            user: user
        });
    }
);


/*
====================================================
UNLIMITED TRIGONOMETRY CALCULATOR
====================================================

कोई credit limit नहीं।
कोई payment नहीं।
कोई database नहीं।
====================================================
*/

app.post(
    "/api/calculate",
    requireLogin,
    (req, res) => {

        try {

            const func =
                String(
                    req.body.function || ""
                );


            const angle =
                Number(
                    req.body.angle
                );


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


            if (
                !Number.isFinite(angle)
            ) {

                return res.status(400).json({

                    success: false,

                    message:
                        "Invalid angle"
                });
            }


            const radians =
                angle *
                Math.PI /
                180;


            let value;


            switch (func) {

                case "sin":

                    value =
                        Math.sin(radians);

                    break;


                case "cos":

                    value =
                        Math.cos(radians);

                    break;


                case "tan":

                    value =
                        Math.tan(radians);

                    break;


                case "cot":

                    value =
                        1 /
                        Math.tan(radians);

                    break;


                case "sec":

                    value =
                        1 /
                        Math.cos(radians);

                    break;


                case "cosec":

                    value =
                        1 /
                        Math.sin(radians);

                    break;
            }


            /*
            Very large/undefined values
            */

            if (
                !Number.isFinite(value)
            ) {

                return res.json({

                    success: true,

                    result: null,

                    message:
                        "Result undefined"
                });
            }


            res.json({

                success: true,

                result:
                    Number(
                        value.toFixed(10)
                    ),

                unlimited: true
            });


        } catch (error) {

            console.error(
                "Calculation error:",
                error
            );

            res.status(500).json({

                success: false,

                message:
                    "Calculation failed"
            });
        }
    }
);


/*
====================================================
WEBSITE
====================================================
*/

app.get(
    "*",
    (req, res) => {

        res.sendFile(
            path.join(
                __dirname,
                "public",
                "index.html"
            )
        );
    }
);


/*
====================================================
START SERVER
====================================================
*/

app.listen(
    PORT,
    "0.0.0.0",
    () => {

        console.log(
            "======================================"
        );

        console.log(
            "Trigonometry Student Solver"
        );

        console.log(
            `Server running on port ${PORT}`
        );

        console.log(
            "Unlimited calculations enabled"
        );

        console.log(
            "======================================"
        );
    }
);
