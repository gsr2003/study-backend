const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected Successfully!'))
  .catch((err) => console.log('❌ MongoDB Connection Error:', err));

// Database Schema & Model update
const dailyStudySchema = new mongoose.Schema({
  date: { type: String, required: true, unique: true },
  coursesData: { type: mongoose.Schema.Types.Mixed, default: {} }, 
}, { minimize: false }); 

const StudyData = mongoose.model('StudyData', dailyStudySchema);

// --- API ENDPOINTS --- //

// 1. GET: Saara data fetch karne ke liye
app.get('/api/study-data', async (req, res) => {
  try {
    const data = await StudyData.find();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Data fetch karne me error aayi' });
  }
});

// 2. POST: Naya time save/update karne ke liye
app.post('/api/study-data', async (req, res) => {
  const { date, coursesData } = req.body;
  try {
    const updatedData = await StudyData.findOneAndUpdate(
      { date: date },
      { coursesData: coursesData },
      { new: true, upsert: true }
    );
    res.json({ message: 'Data saved successfully!', data: updatedData });
  } catch (err) {
    res.status(500).json({ error: 'Data save karne me error aayi' });
  }
});

// 3. DELETE: Kisi history record ko permanently hatane ke liye (NAYA ROUTE)
app.delete('/api/study-data', async (req, res) => {
  const { date } = req.query; // Query parameter se date lenge
  try {
    await StudyData.findOneAndDelete({ date: date });
    res.json({ message: 'Record deleted successfully!' });
  } catch (err) {
    res.status(500).json({ error: 'Data delete karne me error aayi' });
  }
});

// Server Start Karna
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});