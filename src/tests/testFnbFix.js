import fs from 'fs';
import { pdfProcessor } from '../processors/pdfProcessor.js';

async function test() {
  const filePath = process.env.TEST_STATEMENT_PATH || './scripts/sample_statement.pdf';
  const data = fs.readFileSync(filePath);
  const exactBuffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  const result = await pdfProcessor.process(exactBuffer, 'fnb_current');
  
  console.log(`Parsed ${result.transactions.length} transactions.`);
  result.transactions.forEach(tx => {
    console.log(`[${tx.date}] ${tx.amount / 100} - ${tx.raw_description}`);
  });
}

test().catch(console.error);
