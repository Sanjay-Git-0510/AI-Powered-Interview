require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const multer = require('multer');
const interviewRoutes = require('./routes/interviewRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  const {
    getActiveModelName,
    getModelCandidates,
    getQuotaStatus,
  } = require('./utils/geminiClient');
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    mongoConfigured: Boolean(process.env.MONGODB_URI),
    geminiModel: getActiveModelName(),
    quotaStatus: getQuotaStatus(),
    note: getQuotaStatus().blocked
      ? 'Gemini quota cooldown — interview uses offline questions and local scoring'
      : null,
  });
});

app.use('/api/interview', interviewRoutes);

app.use((err, _req, res, _next) => {
  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors || {})
      .map((e) => e.message)
      .join('; ');
    return res.status(400).json({
      error: 'Validation failed',
      message: details || err.message,
    });
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      error: 'File too large',
      message: 'Resume must be under 5MB',
    });
  }
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: 'Upload error', message: err.message });
  }
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: err.message || 'Something went wrong',
  });
});

const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mock-interview';

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log('MongoDB connected');
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });
