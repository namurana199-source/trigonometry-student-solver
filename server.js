const express = require("express");
const session = require("express-session");
const path = require("path");

const app = express();

const PORT = process.env.PORT || 3000;

// Render / HTTPS support
app.set("trust proxy", 1);

// ===============================
// MIDDLEWARE
// ===============================

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ===============================
// SESSION
// ===============================

app.use(
  session({
    secret:
      process.env.SESSION_SECRET ||
      "trigonometry-student-solver-secret-2026",

    resave: false,

    saveUninitialized: false,

    cookie: {
      httpOnly: true,

      secure: "auto",

      sameSite: "lax",

      maxAge: 7 * 24 * 60 * 60 * 1000
    }
  })
);

// ===============================
// STATIC FILES
// ===============================

app.use(
  express.static(
    path.join(__dirname, "public")
  )
);

// ===============================
// LOGIN
// ===============================

app.post("/api/login", (req, res) => {

  const correctUsername =
    process.env.LOGIN_USERNAME || "student";

  const correctPassword =
    process.env.LOGIN_PASSWORD || "1234";

  const username = req.body.user;
  const password = req.body.pass;

  if (
    username === correctUsername &&
    password === correctPassword
  ) {

    req.session.loggedIn = true;

    req.session.username = username;

    req.session.save((error) => {

      if (error) {

        console.error(
          "Session save error:",
          error
        );

        return res.status(500).json({
          success: false,
          message: "Session save failed"
        });
      }

      return res.json({
        success: true,
        message: "Login successful"
      });

    });

  } else {

    return res.status(401).json({
      success: false,
      message: "Wrong username or password"
    });

  }

});

// ===============================
// CHECK LOGIN
// ===============================

app.get("/api/me", (req, res) => {

  if (
    req.session &&
    req.session.loggedIn === true
  ) {

    return res.json({
      loggedIn: true,
      username: req.session.username
    });

  }

  return res.json({
    loggedIn: false
  });

});

// ===============================
// LOGOUT
// ===============================

app.post("/api/logout", (req, res) => {

  req.session.destroy((error) => {

    if (error) {

      console.error(
        "Logout error:",
        error
      );

      return res.status(500).json({
        success: false
      });

    }

    res.clearCookie("connect.sid");

    return res.json({
      success: true
    });

  });

});

// ===============================
// LOGIN CHECK MIDDLEWARE
// ===============================

function requireLogin(req, res, next) {

  if (
    req.session &&
    req.session.loggedIn === true
  ) {

    return next();

  }

  return res.status(401).json({
    success: false,
    message: "Please login first"
  });

}

// ===============================
// TRIGONOMETRY CALCULATOR
// ===============================

app.post(
  "/api/calculate",
  requireLogin,
  (req, res) => {

    let {
      angle,
      base,
      perpendicular,
      hypotenuse,
      functionName
    } = req.body;

    angle =
      angle === null ||
      angle === "" ||
      angle === undefined
        ? null
        : Number(angle);

    base =
      base === null ||
      base === "" ||
      base === undefined
        ? null
        : Number(base);

    perpendicular =
      perpendicular === null ||
      perpendicular === "" ||
      perpendicular === undefined
        ? null
        : Number(perpendicular);

    hypotenuse =
      hypotenuse === null ||
      hypotenuse === "" ||
      hypotenuse === undefined
        ? null
        : Number(hypotenuse);

    // ===============================
    // BASIC VALIDATION
    // ===============================

    if (
      angle !== null &&
      (!Number.isFinite(angle) ||
        angle <= 0 ||
        angle >= 90)
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Angle 0° से ज्यादा और 90° से कम होना चाहिए।"
      });

    }

    const hasBase =
      Number.isFinite(base) && base > 0;

    const hasPerpendicular =
      Number.isFinite(perpendicular) &&
      perpendicular > 0;

    const hasHypotenuse =
      Number.isFinite(hypotenuse) &&
      hypotenuse > 0;

    const hasAngle =
      Number.isFinite(angle) && angle > 0;

    const steps = [];

    let result = null;

    // ===============================
    // ANGLE CALCULATION
    // ===============================

    if (hasAngle) {

      const radians =
        angle * Math.PI / 180;

      if (functionName === "sin") {

        result = Math.sin(radians);

        steps.push(
          `दिया गया Angle A = ${angle}°`
        );

        steps.push(
          `Formula: sin A = P / H`
        );

        steps.push(
          `sin ${angle}° = ${result.toFixed(6)}`
        );

        if (hasHypotenuse) {

          const p =
            hypotenuse * result;

          steps.push(
            `P = H × sin A`
          );

          steps.push(
            `P = ${hypotenuse} × ${result.toFixed(6)}`
          );

          steps.push(
            `P = ${p.toFixed(4)}`
          );

        }

        if (hasPerpendicular) {

          const h =
            perpendicular / result;

          steps.push(
            `H = P / sin A`
          );

          steps.push(
            `H = ${perpendicular} / ${result.toFixed(6)}`
          );

          steps.push(
            `H = ${h.toFixed(4)}`
          );

        }

      }

      else if (functionName === "cos") {

        result = Math.cos(radians);

        steps.push(
          `दिया गया Angle A = ${angle}°`
        );

        steps.push(
          `Formula: cos A = B / H`
        );

        steps.push(
          `cos ${angle}° = ${result.toFixed(6)}`
        );

        if (hasHypotenuse) {

          const b =
            hypotenuse * result;

          steps.push(
            `B = H × cos A`
          );

          steps.push(
            `B = ${hypotenuse} × ${result.toFixed(6)}`
          );

          steps.push(
            `B = ${b.toFixed(4)}`
          );

        }

        if (hasBase) {

          const h =
            base / result;

          steps.push(
            `H = B / cos A`
          );

          steps.push(
            `H = ${base} / ${result.toFixed(6)}`
          );

          steps.push(
            `H = ${h.toFixed(4)}`
          );

        }

      }

      else if (functionName === "tan") {

        result = Math.tan(radians);

        steps.push(
          `दिया गया Angle A = ${angle}°`
        );

        steps.push(
          `Formula: tan A = P / B`
        );

        steps.push(
          `tan ${angle}° = ${result.toFixed(6)}`
        );

        if (hasBase) {

          const p =
            base * result;

          steps.push(
            `P = B × tan A`
          );

          steps.push(
            `P = ${base} × ${result.toFixed(6)}`
          );

          steps.push(
            `P = ${p.toFixed(4)}`
          );

        }

        if (hasPerpendicular) {

          const b =
            perpendicular / result;

          steps.push(
            `B = P / tan A`
          );

          steps.push(
            `B = ${perpendicular} / ${result.toFixed(6)}`
          );

          steps.push(
            `B = ${b.toFixed(4)}`
          );

        }

      }

    }

    // ===============================
    // ALL 3 SIDES
    // ===============================

    else if (
      hasBase &&
      hasPerpendicular &&
      hasHypotenuse
    ) {

      const sinValue =
        perpendicular / hypotenuse;

      const cosValue =
        base / hypotenuse;

      const tanValue =
        perpendicular / base;

      steps.push(
        `Base B = ${base}`
      );

      steps.push(
        `Perpendicular P = ${perpendicular}`
      );

      steps.push(
        `Hypotenuse H = ${hypotenuse}`
      );

      steps.push("");

      // SIN

      steps.push(
        `sin A = P / H`
      );

      steps.push(
        `sin A = ${perpendicular} / ${hypotenuse}`
      );

      steps.push(
        `sin A = ${sinValue.toFixed(6)}`
      );

      steps.push("");

      // COS

      steps.push(
        `cos A = B / H`
      );

      steps.push(
        `cos A = ${base} / ${hypotenuse}`
      );

      steps.push(
        `cos A = ${cosValue.toFixed(6)}`
      );

      steps.push("");

      // TAN

      steps.push(
        `tan A = P / B`
      );

      steps.push(
        `tan A = ${perpendicular} / ${base}`
      );

      steps.push(
        `tan A = ${tanValue.toFixed(6)}`
      );

      steps.push("");

      // ANGLE

      const angleFromSin =
        Math.asin(
          Math.min(
            1,
            Math.max(0, sinValue)
          )
        ) *
        180 /
        Math.PI;

      steps.push(
        `A = sin⁻¹(P / H)`
      );

      steps.push(
        `A = sin⁻¹(${sinValue.toFixed(6)})`
      );

      steps.push(
        `A ≈ ${angleFromSin.toFixed(4)}°`
      );

      if (functionName === "sin") {
        result = sinValue;
      }

      else if (functionName === "cos") {
        result = cosValue;
      }

      else if (functionName === "tan") {
        result = tanValue;
      }

    }

    // ===============================
    // P + H
    // ===============================

    else if (
      hasPerpendicular &&
      hasHypotenuse
    ) {

      result =
        perpendicular / hypotenuse;

      steps.push(
        `P = ${perpendicular}`
      );

      steps.push(
        `H = ${hypotenuse}`
      );

      steps.push("");

      steps.push(
        `sin A = P / H`
      );

      steps.push(
        `sin A = ${perpendicular} / ${hypotenuse}`
      );

      steps.push(
        `sin A = ${result.toFixed(6)}`
      );

      const a =
        Math.asin(
          Math.min(1, result)
        ) *
        180 /
        Math.PI;

      steps.push("");

      steps.push(
        `A = sin⁻¹(${result.toFixed(6)})`
      );

      steps.push(
        `A ≈ ${a.toFixed(4)}°`
      );

    }

    // ===============================
    // B + H
    // ===============================

    else if (
      hasBase &&
      hasHypotenuse
    ) {

      result =
        base / hypotenuse;

      steps.push(
        `B = ${base}`
      );

      steps.push(
        `H = ${hypotenuse}`
      );

      steps.push("");

      steps.push(
        `cos A = B / H`
      );

      steps.push(
        `cos A = ${base} / ${hypotenuse}`
      );

      steps.push(
        `cos A = ${result.toFixed(6)}`
      );

      const a =
        Math.acos(
          Math.min(1, result)
        ) *
        180 /
        Math.PI;

      steps.push("");

      steps.push(
        `A = cos⁻¹(${result.toFixed(6)})`
      );

      steps.push(
        `A ≈ ${a.toFixed(4)}°`
      );

    }

    // ===============================
    // P + B
    // ===============================

    else if (
      hasPerpendicular &&
      hasBase
    ) {

      result =
        perpendicular / base;

      steps.push(
        `P = ${perpendicular}`
      );

      steps.push(
        `B = ${base}`
      );

      steps.push("");

      steps.push(
        `tan A = P / B`
      );

      steps.push(
        `tan A = ${perpendicular} / ${base}`
      );

      steps.push(
        `tan A = ${result.toFixed(6)}`
      );

      const a =
        Math.atan(result) *
        180 /
        Math.PI;

      steps.push("");

      steps.push(
        `A = tan⁻¹(${result.toFixed(6)})`
      );

      steps.push(
        `A ≈ ${a.toFixed(4)}°`
      );

    }

    // ===============================
    // NOTHING
    // ===============================

    else {

      return res.status(400).json({
        success: false,
        message:
          "कम से कम Angle या दो sides डालें।"
      });

    }

    // ===============================
    // FINAL RESPONSE
    // ===============================

    if (
      result === null ||
      !Number.isFinite(result)
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Calculation नहीं हो पाई। Values check करें।"
      });

    }

    return res.json({
      success: true,
      function: functionName,
      result: Number(
        result.toFixed(6)
      ),
      steps: steps
    });

  }
);

// ===============================
// SEND WEBSITE
// ===============================

app.get("*", (req, res) => {

  res.sendFile(
    path.join(
      __dirname,
      "public",
      "index.html"
    )
  );

});

// ===============================
// START SERVER
// ===============================

app.listen(
  PORT,
  "0.0.0.0",
  () => {

    console.log(
      `Server running on port ${PORT}`
    );

  }
);
