import crypto from "node:crypto";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiErrors.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { User } from "../models/user.model.js";
import { EmailVerification } from "../models/emailVerification.model.js";
import { sendVerificationEmail } from "../utils/mailer.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_VERIFICATION_ATTEMPTS = 5;

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
};

const hashCode = (code) =>
  crypto.createHash("sha256").update(code).digest("hex");

const codesMatch = (providedCode, storedHash) => {
  const providedHash = hashCode(providedCode);
  return crypto.timingSafeEqual(
    Buffer.from(providedHash, "utf8"),
    Buffer.from(storedHash, "utf8")
  );
};

const generateAccessAndRefreshTokens = async (userId) => {
  try {
    const user = await User.findById(userId);
    const accessToken = user.generateAccessToken();
    const refreshToken = user.generateRefreshToken();

    user.refreshToken = refreshToken;
    await user.save({ validateBeforeSave: false });

    return { accessToken, refreshToken };
  } catch {
    throw new ApiError(
      500,
      "Something went wrong while generating authentication tokens"
    );
  }
};

const sanitizeUser = (userDoc) => {
  const userObj = userDoc.toObject();
  delete userObj.password;
  delete userObj.refreshToken;
  return userObj;
};

const sendVerificationCode = asyncHandler(async (req, res) => {
  const { email, username } = req.body;

  if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    throw new ApiError(400, "A valid email address is required");
  }

  const normalizedEmail = email.trim().toLowerCase();
  const conflictFilters = [{ email: normalizedEmail }];

  if (typeof username === "string" && username.trim() !== "") {
    conflictFilters.push({ username: username.trim().toLowerCase() });
  }

  const existingUser = await User.findOne({ $or: conflictFilters });
  if (existingUser) {
    throw new ApiError(409, "User with email or username already exists");
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await EmailVerification.findOneAndUpdate(
    { email: normalizedEmail },
    {
      email: normalizedEmail,
      codeHash: hashCode(code),
      attempts: 0,
      expiresAt,
    },
    { upsert: true, new: true }
  );

  try {
    await sendVerificationEmail(normalizedEmail, code);
  } catch (err) {
    await EmailVerification.deleteOne({ email: normalizedEmail });
    throw err;
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        email: normalizedEmail,
        expiresInSeconds: OTP_TTL_MS / 1000,
      },
      "Verification code sent to email"
    )
  );
});

const registerUser = asyncHandler(async (req, res) => {
  const {
    fullName,
    username,
    email,
    password,
    role = "user",
    verificationCode,
  } = req.body;

  if (
    [fullName, username, email, password, verificationCode].some(
      (field) => typeof field !== "string" || field.trim() === ""
    )
  ) {
    throw new ApiError(
      400,
      "All fields including verificationCode are required"
    );
  }

  const normalizedRole =
    typeof role === "string" ? role.trim().toLowerCase() : "";
  if (!["user", "admin"].includes(normalizedRole)) {
    throw new ApiError(400, 'Role must be either "user" or "admin"');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedUsername = username.trim().toLowerCase();

  const verificationRecord = await EmailVerification.findOne({
    email: normalizedEmail,
  });

  if (!verificationRecord || verificationRecord.expiresAt <= new Date()) {
    throw new ApiError(
      400,
      "Verification code expired or not requested. Please request a new code."
    );
  }

  if (verificationRecord.attempts >= MAX_VERIFICATION_ATTEMPTS) {
    throw new ApiError(
      429,
      "Too many failed verification attempts. Please request a new code."
    );
  }

  if (!codesMatch(verificationCode.trim(), verificationRecord.codeHash)) {
    await EmailVerification.updateOne(
      { _id: verificationRecord._id },
      { $inc: { attempts: 1 } }
    );
    throw new ApiError(400, "Invalid verification code");
  }

  const existingUser = await User.findOne({
    $or: [{ email: normalizedEmail }, { username: normalizedUsername }],
  });

  if (existingUser) {
    throw new ApiError(409, "User with email or username already exists");
  }

  const user = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    username: normalizedUsername,
    password,
    role: normalizedRole,
  });

  await EmailVerification.deleteOne({ _id: verificationRecord._id });

  const { accessToken, refreshToken } = await generateAccessAndRefreshTokens(
    user._id
  );
  const createdUser = sanitizeUser(user);

  return res
    .status(201)
    .cookie("accessToken", accessToken, cookieOptions)
    .cookie("refreshToken", refreshToken, cookieOptions)
    .json(
      new ApiResponse(
        201,
        { user: createdUser, accessToken, refreshToken },
        "User registered successfully"
      )
    );
});

const loginUser = asyncHandler(async (req, res) => {
  const { email, username, password } = req.body;

  if ((!email && !username) || !password) {
    throw new ApiError(400, "Email or username and password are required");
  }

  const query = [];
  if (email) query.push({ email: email.trim().toLowerCase() });
  if (username) query.push({ username: username.trim().toLowerCase() });

  const user = await User.findOne({ $or: query });
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const isPasswordValid = await user.isPasswordCorrect(password);
  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid credentials");
  }

  const { accessToken, refreshToken } = await generateAccessAndRefreshTokens(
    user._id
  );
  const loggedInUser = sanitizeUser(user);

  return res
    .status(200)
    .cookie("accessToken", accessToken, cookieOptions)
    .cookie("refreshToken", refreshToken, cookieOptions)
    .json(
      new ApiResponse(
        200,
        { user: loggedInUser, accessToken, refreshToken },
        "User logged in successfully"
      )
    );
});

const logoutUser = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(
    req.user._id,
    { $unset: { refreshToken: 1 } },
    { new: true }
  );

  return res
    .status(200)
    .clearCookie("accessToken", cookieOptions)
    .clearCookie("refreshToken", cookieOptions)
    .json(new ApiResponse(200, {}, "User logged out successfully"));
});

const getCurrentUser = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, req.user, "Current user fetched successfully"));
});

export {
  sendVerificationCode,
  registerUser,
  loginUser,
  logoutUser,
  getCurrentUser,
};
