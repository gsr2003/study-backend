const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected Successfully!'))
  .catch((err) => console.log('❌ MongoDB Connection Error:', err));

// ====================== SCHEMA ======================
const dailyStudySchema = new mongoose.Schema({
  email: { type: String, required: true },
  date: { type: String, required: true },
  coursesData: { type: mongoose.Schema.Types.Mixed, default: {} },
  completedTasks: { type: [String], default: [] }
}, { minimize: false });

// Email + Date unique combination
dailyStudySchema.index({ email: 1, date: 1 }, { unique: true });

const StudyData = mongoose.model('StudyData', dailyStudySchema);

// ====================== STUDY DATA ROUTES ======================

// GET - Only that user's data
app.get('/api/study-data', async (req, res) => {
  try {
    const { email } = req.query;

    console.log("📥 GET request for email:", email);

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const data = await StudyData.find({ email: email });
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Data fetch karne me error aayi' });
  }
});

// POST - Save / Update data for that user
app.post('/api/study-data', async (req, res) => {
  const { email, date, coursesData, completedTasks } = req.body;

  console.log("📤 POST request for email:", email, "date:", date);

  if (!email || !date) {
    return res.status(400).json({ error: 'Email and date are required' });
  }

  try {
    const updateFields = {};
    if (coursesData !== undefined) updateFields.coursesData = coursesData;
    if (completedTasks !== undefined) updateFields.completedTasks = completedTasks;

    const updatedData = await StudyData.findOneAndUpdate(
      { email: email, date: date },
      { $set: updateFields },
      { new: true, upsert: true }
    );

    res.json({ message: 'Data saved successfully!', data: updatedData });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Data save karne me error aayi' });
  }
});


// DELETE SINGLE day
app.delete('/api/study-data', async (req, res) => {
  const { email, date } = req.query;

  console.log("🗑️ DELETE single for email:", email, "date:", date);

  if (!email || !date) {
    return res.status(400).json({ error: 'Email and date are required' });
  }

  try {
    await StudyData.findOneAndDelete({ email: email, date: date });
    res.json({ message: 'Record deleted successfully!' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Data delete karne me error aayi' });
  }
});

// DELETE ALL data of that user
app.delete('/api/study-data/all', async (req, res) => {
  const { email } = req.query;

  console.log("🗑️ DELETE ALL for email:", email);

  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  try {
    const result = await StudyData.deleteMany({ email: email });
    console.log("✅ Deleted documents:", result.deletedCount);

    res.json({ 
      message: 'All study data deleted successfully!',
      deletedCount: result.deletedCount 
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete all data' });
  }
});

// ====================== AUTHENTICATION ======================
const nodemailer = require('nodemailer');
const jwt = require('jsonwebtoken');

const userAuthSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  otp: { type: String },
  otpExpiry: { type: Date }
});

const UserAuth = mongoose.model('UserAuth', userAuthSchema);

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// Send OTP
app.post('/api/auth/send-code', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpExpiry = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    await UserAuth.findOneAndUpdate(
      { email },
      { otp, otpExpiry },
      { upsert: true, new: true }
    );

    await transporter.sendMail({
      from: `"Study Tracker" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Your Login Code - Study Tracker',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 20px; background: #0B0F19; color: #fff; border-radius: 12px;">
          <h2 style="color: #00ffcc;">Study Tracker Login</h2>
          <p>Your one-time login code is:</p>
          <h1 style="letter-spacing: 8px; color: #6c63ff;">${otp}</h1>
          <p style="color: #94a3b8;">This code will expire in <strong>5 minutes</strong>.</p>
          <p style="font-size: 12px; color: #64748b;">If you didn't request this, please ignore this email.</p>
        </div>
      `
    });

    res.json({ message: 'OTP sent successfully to your email' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to send OTP' });
  }
});

// Verify OTP
app.post('/api/auth/verify-code', async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ error: 'Email and OTP are required' });
    }

    const user = await UserAuth.findOne({ email });

    if (!user) {
      return res.status(400).json({ error: 'Invalid email or OTP' });
    }

    if (user.otp !== otp) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }

    if (user.otpExpiry < new Date()) {
      return res.status(400).json({ error: 'OTP has expired' });
    }

    // Clear OTP
    user.otp = undefined;
    user.otpExpiry = undefined;
    await user.save();

    const token = jwt.sign(
      { email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Login successful',
      token,
      email: user.email
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Verification failed' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});