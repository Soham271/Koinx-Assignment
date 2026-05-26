import express from 'express';
import multer from 'multer';
import { uploadTransactions } from '../controllers/ingestionController.js';
import fs from 'fs';
import path from 'path';

const router = express.Router();

const uploadDir = 'uploads/';
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({ dest: uploadDir });

router.post('/upload', upload.fields([
  { name: 'userTransactions', maxCount: 1 },
  { name: 'exchangeTransactions', maxCount: 1 }
]), uploadTransactions);

export default router;
