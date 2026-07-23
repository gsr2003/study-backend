const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected Successfully!'))
  .catch((err) => console.log('❌ MongoDB Connection Error:', err));

// ====================== STUDY DATA SCHEMA ======================
const dailyStudySchema = new mongoose.Schema({
  email: { type: String, required: true },
  date: { type: String, required: true },
  coursesData: { type: mongoose.Schema.Types.Mixed, default: {} },
  completedTasks: { type: [String], default: [] }
}, { minimize: false });

dailyStudySchema.index({ email: 1, date: 1 }, { unique: true });

const StudyData = mongoose.model('StudyData', dailyStudySchema);

// ====================== USER SCHEMA (Email + Password) ======================
const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const User = mongoose.model('User', userSchema);

// ====================== STUDY DATA ROUTES ======================

// GET - Only that user's data
app.get('/api/study-data', async (req, res) => {
  try {
    const { email } = req.query;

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

// POST - Save / Update data
app.post('/api/study-data', async (req, res) => {
  const { email, date, coursesData, completedTasks } = req.body;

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

  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  try {
    const result = await StudyData.deleteMany({ email: email });
    res.json({
      message: 'All study data deleted successfully!',
      deletedCount: result.deletedCount
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete all data' });
  }
});

// ====================== AUTHENTICATION ROUTES ======================

// REGISTER
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create user
    const newUser = new User({
      email: email.toLowerCase(),
      password: hashedPassword
    });

    await newUser.save();

    // Generate JWT
    const token = jwt.sign(
      { email: newUser.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: 'Registration successful',
      token,
      email: newUser.email
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// LOGIN
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }


// CHANGE PASSWORD
app.post('/api/auth/change-password', async (req, res) => {
  try {
    const { email, currentPassword, newPassword } = req.body;

    if (!email || !currentPassword || !newPassword) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(400).json({ error: 'User not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// DELETE ACCOUNT
app.delete('/api/auth/delete-account', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    // Delete user
    await User.findOneAndDelete({ email: email.toLowerCase() });

    // Delete all study data of that user
    await StudyData.deleteMany({ email: email.toLowerCase() });

    res.json({ message: 'Account deleted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete account' });
  }
});


    // Find user
    const user = await User.findOne({ email: email.toLowerCase() });

    // Agar email register nahi hai
    if (!user) {
      return res.status(400).json({ error: 'Email not registered. Please register first.' });
    }

    // Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid password' });
    }

    // Generate JWT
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
    res.status(500).json({ error: 'Login failed' });
  }
});

// ====================== SERVER ======================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});