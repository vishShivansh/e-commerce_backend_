# Complete Workflow Example - All Features Demo

This document shows a comprehensive example workflow that demonstrates all node types and features available in the system.

## Workflow Overview

**Name:** Complete Feature Demo Workflow  
**Description:** A comprehensive workflow demonstrating all node types and features  
**Trigger:** WhatsApp Message  
**Status:** Inactive (for demonstration)

## Workflow Flow Diagram

```
[Trigger: WhatsApp] 
    ↓
[Variable: Set API Base URL]
    ↓
[HTTP: Fetch Customer Data]
    ↓
[Transform: Format Customer Data]
    ↓
[Condition: Check if Greeting]
    ├─→ (TRUE) → [LLM: Generate AI Response] → [Loop: Process Recommendations] → [Delay: Wait 2s] → [Action: Send WhatsApp]
    └─→ (FALSE) → [HTTP: Fetch Product Info] → [Error Handler: Retry on Error] → [Action: Send Product Info]
```

## Node Details with All Fields

### 1. Trigger Node (WhatsApp)
- **Type:** Trigger
- **Label:** WhatsApp Message Trigger
- **Trigger Type:** WhatsApp
- **Platform:** WhatsApp
- **What it does:** Starts the workflow when a WhatsApp message is received

### 2. Variable Node
- **Type:** Variable
- **Label:** Store API Base URL
- **Variable Name:** `apiBaseUrl`
- **Variable Value:** `https://api.example.com`
- **What it does:** Sets a reusable variable that can be accessed later using `{{$variables.apiBaseUrl}}`

### 3. HTTP Request Node
- **Type:** HTTP
- **Label:** Fetch Customer Data
- **Method:** GET
- **URL:** `{{$variables.apiBaseUrl}}/customers/{{$json.from}}`
- **Headers:**
  ```json
  {
    "Content-Type": "application/json",
    "Authorization": "Bearer {{$variables.apiToken}}"
  }
  ```
- **Body:** (empty for GET request)
- **Timeout:** 30000ms (30 seconds)
- **What it does:** Fetches customer data from an external API using the phone number from the trigger

### 4. Transform Node
- **Type:** Transform
- **Label:** Format Customer Data
- **Input Data:** `{{$node['http-1'].json.data}}`
- **Field Mapping:**
  ```json
  {
    "customerId": "{{$json.id}}",
    "customerName": "{{$json.firstName}} {{$json.lastName}}",
    "customerEmail": "{{$json.email}}",
    "customerPhone": "{{$json.phone}}",
    "isVIP": "{{$json.membershipLevel === 'VIP'}}"
  }
  ```
- **What it does:** Transforms the raw API response into a structured format with combined fields

### 5. Condition Node
- **Type:** Condition
- **Label:** Check if Greeting
- **Condition Name:** Is Greeting
- **Condition Expression:** `{{$json.message.toLowerCase().includes('hello') || $json.message.toLowerCase().includes('hi')}}`
- **Condition Logic:** `message contains 'hello' or message contains 'hi'`
- **Status:** Active
- **What it does:** Routes the workflow - if it's a greeting, go to LLM; otherwise, fetch product info

### 6. LLM Node (AI Response)
- **Type:** LLM
- **Label:** Generate AI Response
- **Model:** openai/gpt-4 (overrides workflow default)
- **Prompt:** `The customer said: {{$json.message}}. Customer name: {{$node['transform-1'].json.customerName}}. Generate a friendly, helpful response.`
- **What it does:** Uses AI to generate a personalized response based on the customer's message and data

### 7. Loop Node
- **Type:** Loop
- **Label:** Process Product Recommendations
- **Loop Type:** Array
- **Input Data:** `{{$node['llm-1'].json.recommendations}}`
- **Continue on Error:** Yes
- **Max Iterations:** 10
- **What it does:** Iterates through product recommendations from the LLM response

### 8. Delay Node
- **Type:** Delay
- **Label:** Wait Before Sending
- **Delay:** 2 seconds
- **What it does:** Adds a 2-second pause before sending the message (rate limiting)

### 9. Action Node (Send Message)
- **Type:** Action
- **Label:** Send WhatsApp Response
- **Action Type:** Send WhatsApp
- **Message:** `Hello {{$node['transform-1'].json.customerName}}! {{$node['llm-1'].json.response}}`
- **Platform:** WhatsApp
- **What it does:** Sends a personalized WhatsApp message to the customer

### 10. HTTP Request Node (Product Search)
- **Type:** HTTP
- **Label:** Fetch Product Info
- **Method:** POST
- **URL:** `{{$variables.apiBaseUrl}}/products/search`
- **Headers:**
  ```json
  {
    "Content-Type": "application/json",
    "Authorization": "Bearer {{$variables.apiToken}}"
  }
  ```
- **Body:**
  ```json
  {
    "query": "{{$json.message}}",
    "customerId": "{{$node['transform-1'].json.customerId}}"
  }
  ```
- **Timeout:** 30000ms
- **What it does:** Searches for products based on the customer's message

### 11. Error Handler Node
- **Type:** Error
- **Label:** Handle API Errors
- **Error Action:** Retry with Backoff
- **Max Retries:** 3
- **Retry Delay:** 1000ms (1 second)
- **What it does:** If the HTTP request fails, retries up to 3 times with exponential backoff

### 12. Action Node (Send Product Info)
- **Type:** Action
- **Label:** Send Product Info
- **Action Type:** Send WhatsApp
- **Message:** `Here are the products matching your search: {{$node['http-2'].json.products}}`
- **Platform:** WhatsApp
- **What it does:** Sends product search results to the customer

## Workflow Configuration

### LLM Configuration
- **Provider:** OpenRouter
- **Use Global Config:** Yes
- **Additional Models:**
  - openai/gpt-4
  - anthropic/claude-3-5-sonnet
- **Temperature:** 0.7
- **Max Tokens:** 500
- **System Prompt:** "You are a helpful customer service assistant for an art and craft store..."

### Response Templates
1. **Greeting Template:**
   - Keyword: "greeting"
   - Response: "Hello! Welcome to our store. How can I help you today?"
   - Use LLM: No

2. **Price Template:**
   - Keyword: "price"
   - Response: "Let me check the pricing for you."
   - Use LLM: Yes
   - LLM Prompt: "The customer is asking about pricing..."

### Rate Limiting
- **Max Executions Per Hour:** 100

## Expression Language Examples Used

1. **Variable Access:**
   - `{{$variables.apiBaseUrl}}` - Access workflow variable
   - `{{$variables.apiToken}}` - Access another variable

2. **Node Data Access:**
   - `{{$json.from}}` - Access trigger data
   - `{{$node['http-1'].json.data}}` - Access specific node's output
   - `{{$node['transform-1'].json.customerName}}` - Access transformed data

3. **String Operations:**
   - `{{$json.message.toLowerCase()}}` - Convert to lowercase
   - `{{$json.firstName}} {{$json.lastName}}` - Concatenate strings

4. **Conditional Logic:**
   - `{{$json.membershipLevel === 'VIP'}}` - Boolean comparison
   - `{{$json.message.includes('hello')}}` - String contains check

5. **Function Calls:**
   - `{{Math.max(0, $json.age)}}` - Math functions
   - `{{$json.price.toFixed(2)}}` - Number formatting

## How to Use This Example

1. **Import the Workflow:**
   - Copy the JSON from `WORKFLOW_EXAMPLE_COMPLETE.json`
   - In the Workflow Manager, create a new workflow
   - Use the "Load Workflow" feature or manually configure each node

2. **Configure Required Settings:**
   - Set up WhatsApp credentials in AI Configuration Manager
   - Configure OpenRouter API key in AI Configuration Manager
   - Update API URLs and tokens in Variable nodes

3. **Test the Workflow:**
   - Activate the workflow
   - Send a test WhatsApp message
   - Monitor execution in the Conversations tab
   - Check execution history for debugging

## Features Demonstrated

✅ **All Node Types:**
- Trigger (WhatsApp)
- Variable
- HTTP Request
- Transform
- Condition (with true/false paths)
- LLM (AI Response)
- Loop
- Delay
- Action (Send Message)
- Error Handler

✅ **Expression Language:**
- Variable references
- Node data access
- String operations
- Conditional expressions
- Function calls

✅ **Advanced Features:**
- Multiple HTTP methods (GET, POST)
- JSON header configuration
- Dynamic URL construction
- Data transformation
- Conditional routing
- Error handling with retry
- Rate limiting
- Response templates

✅ **Best Practices:**
- Descriptive node labels
- Proper error handling
- Rate limiting delays
- Structured data transformation
- Reusable variables

## Next Steps

1. Customize the workflow for your specific use case
2. Add more conditions for different message types
3. Integrate with your actual APIs
4. Add more response templates
5. Configure additional LLM models
6. Set up monitoring and logging

