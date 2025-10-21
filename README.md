# Appointment Service

A serverless Node.js service for managing appointments, built with **AWS Lambda**, **DynamoDB**, **SNS**, **SQS**, and **EventBridge**. The service supports creating appointments, publishing notifications, and processing approved appointments.

---

## Table of Contents

* [Features](#features)
* [Architecture](#architecture)
* [Requirements](#requirements)
* [Setup & Deployment](#setup--deployment)
* [Environment Variables](#environment-variables)
* [API Endpoints](#api-endpoints)
* [Testing](#testing)
* [License](#license)

---

## Features

* Create appointments via HTTP API (POST `/appointments`)
* Retrieve appointments by insured ID (GET `/appointments/{insuredId}`)
* Automatically publish appointment events to **SNS**
* Process approved appointments via **SQS**
* DynamoDB table with GSI indexes for querying by `scheduleId`, `insuredId`, `requestStatus`, and `status`
* EventBridge integration for approved appointments
* Full Serverless Framework setup with offline support

---

## Architecture

```
HTTP API --> Lambda (appointment) --> DynamoDB
                     |--> SNS --> SQS (PE/CL) --> Lambda (appointmentPE/CL)
Lambda (SQS Approved) --> DynamoDB update
EventBridge --> SQS ApprovedQueue --> Lambda (appointment)
```

* **Lambda `appointment`**: Handles HTTP requests and processes approved SQS messages.
* **Lambda `appointmentPE` / `appointmentCL`**: Processes SQS messages for respective countries.
* **DynamoDB**: Stores appointments with `appointmentId` (HASH) and `countryISO` (RANGE).
* **SNS**: Publishes appointment events for SQS queues.
* **SQS**: PE and CL queues for country-specific appointments; ApprovedQueue for completed appointments.
* **EventBridge**: Sends events for approved appointments to ApprovedQueue.

---

## Requirements

* Node.js 18.x
* npm or yarn
* Serverless Framework (`npm install -g serverless`)
* AWS CLI configured with your credentials

---

## Setup & Deployment

1. Clone the repository:

```bash
git clone <repo-url>
cd appointment-service
```

2. Install dependencies:

```bash
npm install
```

3. Create a `.env` file for local development (see [Environment Variables](#environment-variables)).

4. Deploy to AWS:

```bash
serverless deploy
```

5. Run offline locally:

```bash
serverless offline
```

---

## Environment Variables

For local development, create a `.env` file:

```env
DYNAMO_TABLE=AppointmentDynamoDB
SNS_TOPIC_ARN=arn:aws:sns:us-east-1:123456789012:AppointmentSNS
SQS_PE_URL=https://sqs.us-east-1.amazonaws.com/123456789012/SQSPEQueue
SQS_CL_URL=https://sqs.us-east-1.amazonaws.com/123456789012/SQSCLQueue
SQS_APPROVED_URL=https://sqs.us-east-1.amazonaws.com/123456789012/SQSApprovedQueue
EVENT_BUS_NAME=AppointmentEventBridge
RDS_HOST=<your-rds-host>
RDS_USER=<your-rds-user>
RDS_PASS=<your-rds-password>
```

* **DYNAMO_TABLE**: DynamoDB table name for appointments
* **SNS_TOPIC_ARN**: ARN of the SNS topic for notifications
* **SQS_PE_URL / SQS_CL_URL / SQS_APPROVED_URL**: SQS queue URLs
* **EVENT_BUS_NAME**: EventBridge bus name
* **RDS_HOST / RDS_USER / RDS_PASS**: MySQL database credentials

> When deployed to AWS, these environment variables are set in the Lambda functions automatically.

---

## API Endpoints

### POST `/appointments`

Create a new appointment.

**Request body:**

```json
{
  "insuredId": "01234",
  "scheduleId": 101,
  "centerId": 5,
  "specialtyId": 12,
  "medicId": 99,
  "date": "2025-10-22T14:30:00Z",
  "countryISO": "PE"
}
```

**Validations:**

* `insuredId`: 5-digit string (e.g., `"01234"`)
* `scheduleId`: number
* `centerId`, `specialtyId`, `medicId`: number or `null`
* `date`: ISO 8601 format
* `countryISO`: `"PE"` or `"CL"`

**Responses:**

* `201 Created`: Appointment created and published to SNS
* `400 Bad Request`: Invalid payload

---

### GET `/appointments/{insuredId}`

Retrieve all appointments for an insured ID.

**Responses:**

* `200 OK`: Returns an array of appointment items
* `400 Bad Request`: Missing `insuredId`

---

## Testing

### HTTP API

Use **curl** or **Postman**:

```bash
curl -X POST https://<api-id>.execute-api.us-east-1.amazonaws.com/appointments \
  -H "Content-Type: application/json" \
  -d '{
    "insuredId": "01234",
    "scheduleId": 101,
    "centerId": 5,
    "specialtyId": 12,
    "medicId": 99,
    "date": "2025-10-22T14:30:00Z",
    "countryISO": "PE"
  }'
```

```bash
curl https://<api-id>.execute-api.us-east-1.amazonaws.com/appointments/01234
```

### SNS & SQS

Publish a test message:

```bash
aws sns publish \
  --topic-arn arn:aws:sns:us-east-1:123456789012:AppointmentSNS \
  --message '{"insuredId":"01234","scheduleId":101,"countryISO":"PE"}' \
  --message-attributes '{"countryISO":{"DataType":"String","StringValue":"PE"}}'
```

Receive messages from SQS:

```bash
aws sqs receive-message --queue-url https://sqs.us-east-1.amazonaws.com/123456789012/SQSPEQueue
```

### Local Development

Run serverless offline:

```bash
serverless offline
```

Use **Postman** or **curl** to test HTTP endpoints locally.

---

## License

MIT License © 2025
