import fs from 'fs';
import { parse } from 'fast-csv';
import { z } from 'zod';
import Transaction from '../models/Transaction.js';

// Schema for raw CSV row
const rawCsvSchema = z.object({
  transaction_id: z.string().min(1, "Transaction ID is required"),
  timestamp: z.string().min(1, "Timestamp is required").refine(val => !isNaN(Date.parse(val)), {
    message: "Invalid date format",
  }),
  type: z.string().min(1, "Type is required"),
  asset: z.string().min(1, "Asset is required"),
  quantity: z.string().min(1, "Quantity is required").refine(val => !isNaN(parseFloat(val)), {
    message: "Quantity must be a valid number",
  }),
  price_usd: z.string().optional().refine(val => val === '' || val === undefined || !isNaN(parseFloat(val)), {
    message: "Price USD must be a valid number",
  }),
  fee: z.string().optional().refine(val => val === '' || val === undefined || !isNaN(parseFloat(val)), {
    message: "Fee must be a valid number",
  }),
  note: z.string().optional(),
});

// Helper for asset standardization
const standardizeAsset = (asset) => {
  const normalized = asset.trim().toLowerCase();
  const aliasMap = {
    'bitcoin': 'BTC',
    'ethereum': 'ETH',
    'tether': 'USDT',
    // add more if needed
  };
  
  if (aliasMap[normalized]) {
    return aliasMap[normalized];
  }
  return asset.trim().toUpperCase();
};

export const processCsvAndSave = (filePath, source, runId) => {
  return new Promise((resolve, reject) => {
    const records = [];
    let processedCount = 0;
    
    fs.createReadStream(filePath)
      .pipe(parse({ headers: true, trim: true }))
      .on('error', error => {
        reject(error);
      })
      .on('data', row => {
        // Validate Row
        const validationResult = rawCsvSchema.safeParse(row);
        
        let isValid = true;
        let errorReason = '';
        
        if (!validationResult.success) {
          isValid = false;
          // Collect all error messages
          errorReason = validationResult.error.issues.map(issue => `${issue.path[0]}: ${issue.message}`).join(', ');
        }
        
        let parsedTimestamp = null;
        let standardizedAsset = row.asset ? row.asset : '';
        let quantity = null;
        let price_usd = null;
        let fee = null;

        // Standardization and conversion (even if partially invalid, we try to parse what we can)
        if (row.timestamp && !isNaN(Date.parse(row.timestamp))) {
          parsedTimestamp = new Date(row.timestamp);
        }
        
        if (row.asset) {
          standardizedAsset = standardizeAsset(row.asset);
        }
        
        if (row.quantity && !isNaN(parseFloat(row.quantity))) {
          quantity = parseFloat(row.quantity);
        }
        
        if (row.price_usd && !isNaN(parseFloat(row.price_usd))) {
          price_usd = parseFloat(row.price_usd);
        }
        
        if (row.fee && !isNaN(parseFloat(row.fee))) {
          fee = parseFloat(row.fee);
        }

        records.push({
          runId,
          source,
          transaction_id: row.transaction_id || '',
          timestamp: parsedTimestamp,
          type: row.type ? row.type.trim() : '',
          asset: standardizedAsset,
          quantity: quantity,
          price_usd: price_usd,
          fee: fee,
          note: row.note || '',
          isValid,
          errorReason,
        });

        processedCount++;
      })
      .on('end', async () => {
        try {
          if (records.length > 0) {
            // Batch insert for performance
            await Transaction.insertMany(records);
          }
          resolve(processedCount);
        } catch (error) {
          reject(error);
        }
      });
  });
};
