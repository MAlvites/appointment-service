import { APIGatewayProxyHandlerV2, SQSEvent } from "aws-lambda";
import AWS from "aws-sdk";
import { v4 as uuidv4 } from "uuid";
import dotenv from "dotenv";
dotenv.config();

const dynamo = new AWS.DynamoDB.DocumentClient();
const sns = new AWS.SNS();

const tableName = process.env.DYNAMO_TABLE!;
const topicArn = process.env.SNS_TOPIC_ARN!;

// Utility: check if value is a 5-digit string
const isFiveDigitString = (value: any): boolean =>
  typeof value === "string" && /^[0-9]{5}$/.test(value);

// Utility: check ISO 8601 date
const isValidDate = (value: any): boolean => {
  if (!value) return true; // optional
  return !isNaN(Date.parse(value));
};

// -------------------- MAIN HANDLER --------------------
export const handler = async (event: any) => {
  // ----------------------------------------------------
  // 📨 1️⃣ If it's triggered by SQS (approved updates)
  // ----------------------------------------------------
  if (event.Records && Array.isArray(event.Records)) {
    console.log(`Received ${event.Records.length} messages from SQSApprovedQueue`);

    for (const record of event.Records) {
      try {
        const body = JSON.parse(record.body);

        const {
          appointmentId,
          insuredId,
          countryISO,
          scheduleId,
          centerId,
          specialtyId,
          medicId,
          date,
          requestStatus = "completed",
          status = 1,
        } = body;

        if (!appointmentId || !countryISO) {
          console.warn("Skipping record: missing appointmentId or countryISO", body);
          continue;
        }

        // Check if the appointment exists in DynamoDB
        const existing = await dynamo
          .get({
            TableName: tableName,
            Key: { appointmentId, countryISO },
          })
          .promise();

        if (existing.Item) {
          // Update requestStatus → "completed"
          await dynamo
            .update({
              TableName: tableName,
              Key: { appointmentId, countryISO },
              UpdateExpression: "set requestStatus = :status",
              ExpressionAttributeValues: {
                ":status": "completed",
              },
            })
            .promise();

          console.log(`✅ Updated appointment ${appointmentId} → completed`);
        } else {
          // Create a new item if it doesn’t exist
          const newItem = {
            appointmentId,
            insuredId,
            countryISO,
            scheduleId,
            centerId,
            specialtyId,
            medicId,
            date,
            requestStatus: "completed",
            status,
          };

          await dynamo
            .put({
              TableName: tableName,
              Item: newItem,
            })
            .promise();

          console.log(`🆕 Created completed appointment: ${appointmentId}`);
        }
      } catch (err) {
        console.error("Error processing SQS record:", err);
      }
    }
    return { statusCode: 200, body: JSON.stringify({ message: "SQS messages processed" }) };
  }

  // ----------------------------------------------------
  // 🌐 2️⃣ Otherwise, handle HTTP API (POST or GET)
  // ----------------------------------------------------
  try {
    const method = event.requestContext?.http?.method;

    // -------------------- POST /appointments --------------------
    if (method === "POST") {
      if (!event.body) {
        return {
          statusCode: 400,
          body: JSON.stringify({ message: "Missing body in request." }),
        };
      }

      const body = JSON.parse(event.body);
      const {
        insuredId,
        scheduleId,
        centerId = null,
        specialtyId = null,
        medicId = null,
        date = null,
        countryISO,
      } = body;

      // Validate required fields
      const errors: string[] = [];
      if (!insuredId || !isFiveDigitString(insuredId))
        errors.push("insuredId must be a 5-digit string (e.g., '01234').");
      if (typeof scheduleId !== "number")
        errors.push("scheduleId must be a number.");
      if (centerId !== null && typeof centerId !== "number")
        errors.push("centerId must be a number or null.");
      if (specialtyId !== null && typeof specialtyId !== "number")
        errors.push("specialtyId must be a number or null.");
      if (medicId !== null && typeof medicId !== "number")
        errors.push("medicId must be a number or null.");
      if (!isValidDate(date))
        errors.push("date must follow ISO 8601 format (e.g., 2024-09-30T12:30:00Z).");
      if (!["PE", "CL"].includes(countryISO))
        errors.push("countryISO must be either 'PE' or 'CL'.");

      if (errors.length > 0)
        return {
          statusCode: 400,
          body: JSON.stringify({ message: "Invalid payload", errors }),
        };

      // Generate appointmentId
      const appointmentId = uuidv4();

      // Save to DynamoDB
      const item = {
        appointmentId,
        insuredId,
        countryISO,
        scheduleId,
        centerId,
        specialtyId,
        medicId,
        date,
        requestStatus: "pending",
        status: 1,
      };

      await dynamo
        .put({ TableName: tableName, Item: item })
        .promise();
      
      // Publish to SNS
      await sns
        .publish({
          TopicArn: topicArn,
          Message: JSON.stringify(item),
          MessageAttributes: {
            countryISO: { DataType: "String", StringValue: countryISO },
          },
        })
        .promise();

      return {
        statusCode: 201,
        body: JSON.stringify({
          message: "Appointment created and published successfully",
          item,
        }),
      };
    }

    // -------------------- GET /appointments/{insuredId} --------------------
    if (method === "GET") {
      const insuredId = event.pathParameters?.insuredId;
      if (!insuredId) {
        return {
          statusCode: 400,
          body: JSON.stringify({ message: "Missing insuredId in path." }),
        };
      }

      const result = await dynamo
        .query({
          TableName: tableName,
          IndexName: "insuredId-index",
          KeyConditionExpression: "insuredId = :i",
          ExpressionAttributeValues: { ":i": insuredId },
        })
        .promise();

      return {
        statusCode: 200,
        body: JSON.stringify(result.Items ?? []),
      };
    }

    // Unsupported method
    return {
      statusCode: 405,
      body: JSON.stringify({ message: `Unsupported method: ${method}` }),
    };
  } catch (error: any) {
    console.error("Error:", error);
    return {
      statusCode: 500,
      body: JSON.stringify({ message: "Internal server error", error: error.message }),
    };
  }
};
