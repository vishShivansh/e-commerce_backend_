# Razorpay Payment Integration Setup

## Environment Variables

Add the following environment variables to your `.env` file:

```env
# Razorpay Configuration
RAZORPAY_KEY_ID=your_razorpay_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
```

## Getting Razorpay Credentials

1. Sign up at [Razorpay Dashboard](https://dashboard.razorpay.com/)
2. Go to Settings → API Keys
3. Generate API keys (Test mode for development, Live mode for production)
4. Copy the Key ID and Key Secret
5. Add them to your `.env` file

## Installation

Install the Razorpay package:

```bash
cd src/backend
npm install razorpay
```

## Features

- **Order Creation**: Create Razorpay orders for payment processing
- **Payment Verification**: Verify payment signatures for security
- **Refund Processing**: Process refunds for cancelled orders
- **Order Management**: Full order lifecycle management with payment status tracking

## API Endpoints

### Create Razorpay Order
```
POST /api/razorpay/create-order
Body: {
  amount: number,
  currency: string (default: 'INR'),
  receipt: string (optional),
  notes: object (optional)
}
```

### Verify Payment
```
POST /api/razorpay/verify-payment
Body: {
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string,
  orderId: string (optional)
}
```

### Process Refund
```
POST /api/razorpay/refund
Body: {
  paymentId: string,
  amount: number (optional - full refund if not provided),
  orderId: string (optional)
}
```

## Frontend Integration

The admin dashboard includes:
- Order management with payment status
- Razorpay payment tracking
- Refund processing capabilities
- Payment verification

## Testing

For testing, use Razorpay test mode:
- Test cards: https://razorpay.com/docs/payments/test-cards/
- Test credentials from Razorpay dashboard

