import { SQSEvent } from "aws-lambda";
import AWS from "aws-sdk";
import mysql from "mysql2/promise";
import dotenv from "dotenv";
dotenv.config();

const eventBridge = new AWS.EventBridge();

// --- Environment variables ---
const RDS_HOST = process.env.RDS_HOST!;
const RDS_USER = process.env.RDS_USER!;
const RDS_PASS = process.env.RDS_PASS!;
const RDS_DB = process.env.RDS_DB!; // should be "mysql_cl"

export const handler = async (event: SQSEvent) => {
  console.log(`📥 Received ${event.Records.length} messages from SQSCLQueue`);

  // Create MySQL connection
  const connection = await mysql.createConnection({
    host: RDS_HOST,
    user: RDS_USER,
    password: RDS_PASS,
    database: RDS_DB,
  });

  try {
    for (const record of event.Records) {
      const body = JSON.parse(record.body);
      console.log("Processing message:", body);

      const {
        appointmentId,
        insuredId,
        scheduleId,
        centerId,
        specialtyId,
        medicId,
        date,
        requestStatus,
        status,
      } = body;

      if (!appointmentId || !insuredId || !scheduleId) {
        console.warn("⚠️ Skipping invalid message:", body);
        continue;
      }

      const insertQuery = `
        INSERT INTO appointments_cl 
            (appointment_id, insured_id, schedule_id, center_id, specialty_id, medic_id, date, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE 
            insured_id = VALUES(insured_id),
            schedule_id = VALUES(schedule_id),
            center_id = VALUES(center_id),
            specialty_id = VALUES(specialty_id),
            medic_id = VALUES(medic_id),
            date = VALUES(date),
            status = VALUES(status);
        `;

        await connection.execute(insertQuery, [
        appointmentId,          // ✅ inserts into appointment_id
        insuredId,
        scheduleId,
        centerId ?? null,
        specialtyId ?? null,
        medicId ?? null,
        date ?? null,
        status ?? 1,
        ]);

      console.log(`✅ Saved appointment ${appointmentId} into mysql_cl`);

      // --- 2️⃣ Send event to EventBridge ---
      const eventParams = {
        Entries: [
          {
            Source: "appointment.cl",
            DetailType: "appointment.confirmed",
            Detail: JSON.stringify({
              appointmentId,
              insuredId,
              countryISO: "CL",
              scheduleId,
              requestStatus: "completed",
              status,
            }),
            EventBusName: process.env.EVENT_BUS_NAME,
          },
        ],
      };

      await eventBridge.putEvents(eventParams).promise();
      console.log(`📤 Sent appointment ${appointmentId} to EventBridge`);
    }
  } catch (error: any) {
    console.error("❌ Error processing SQSCLQueue messages:", error);
    throw error;
  } finally {
    await connection.end();
  }

  return { statusCode: 200, body: "SQSCLQueue batch processed successfully" };
};
