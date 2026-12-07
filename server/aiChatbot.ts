import { GoogleGenAI, FunctionDeclaration, Type } from '@google/genai';
import { db } from './db';

const getCustomerOrderTool: FunctionDeclaration = {
  name: 'getCustomerOrder',
  description: 'Lookup customer order details by order number or customer phone number',
  parameters: {
    type: Type.OBJECT,
    properties: {
      orderNumber: {
        type: Type.STRING,
        description: 'Order reference number like APX-2026-9041',
      },
      customerPhone: {
        type: Type.STRING,
        description: 'Customer contact phone number',
      },
    },
    required: ['customerPhone'],
  },
};

const getOrderTrackingTool: FunctionDeclaration = {
  name: 'getOrderTracking',
  description: 'Get live shipping and parcel tracking updates, current location, and rider coordinates',
  parameters: {
    type: Type.OBJECT,
    properties: {
      orderNumber: {
        type: Type.STRING,
        description: 'Order reference number like APX-2026-9041',
      },
    },
    required: ['orderNumber'],
  },
};

const getProductTool: FunctionDeclaration = {
  name: 'getProduct',
  description: 'Search products by keyword or get specific product price, availability, warranty and specifications',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description: 'Product name or search keyword, e.g. "Sony XM5" or "iPhone 15"',
      },
    },
    required: ['query'],
  },
};

const getRewardBalanceTool: FunctionDeclaration = {
  name: 'getRewardBalance',
  description: 'Check customer loyalty points balance and tier status',
  parameters: {
    type: Type.OBJECT,
    properties: {
      customerPhone: {
        type: Type.STRING,
        description: 'Customer phone number',
      },
    },
    required: ['customerPhone'],
  },
};

const getGiftEligibilityTool: FunctionDeclaration = {
  name: 'getGiftEligibility',
  description: 'Check available free gifts in the Gift Center and required points',
  parameters: {
    type: Type.OBJECT,
    properties: {
      customerPhone: {
        type: Type.STRING,
        description: 'Optional customer phone to check eligible redeemable gifts based on their points',
      },
    },
  },
};

const getShippingFeeTool: FunctionDeclaration = {
  name: 'getShippingFee',
  description: 'Get delivery charge and delivery time estimate for Dhaka areas or outside Dhaka',
  parameters: {
    type: Type.OBJECT,
    properties: {
      areaOrCity: {
        type: Type.STRING,
        description: 'Area in Dhaka like "Dhanmondi", "Uttara", "Mirpur" or "Outside Dhaka"',
      },
    },
    required: ['areaOrCity'],
  },
};

const createSupportTicketTool: FunctionDeclaration = {
  name: 'createSupportTicket',
  description: 'Create an official support ticket when customer requests escalation to human staff',
  parameters: {
    type: Type.OBJECT,
    properties: {
      customerName: { type: Type.STRING, description: 'Customer full name' },
      customerPhone: { type: Type.STRING, description: 'Customer contact phone' },
      subject: { type: Type.STRING, description: 'Ticket subject summary' },
      description: { type: Type.STRING, description: 'Detailed problem explanation' },
      category: {
        type: Type.STRING,
        description: 'Ticket category: Order, Delivery, Product, Payment, Refund, or General',
      },
    },
    required: ['customerName', 'customerPhone', 'subject', 'description'],
  },
};

export async function handleAiChatQuery(params: {
  message: string;
  customerPhone?: string;
  customerName?: string;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
}): Promise<{ reply: string; toolsUsed: string[]; shouldHandoverToAgent?: boolean }> {
  const toolsUsed: string[] = [];

  const executeTool = (name: string, args: Record<string, unknown>): Record<string, unknown> => {
    toolsUsed.push(name);
    try {
      if (name === 'getCustomerOrder') {
        const phone = (args.customerPhone as string) || params.customerPhone;
        const orderNum = args.orderNumber as string | undefined;
        if (!phone && !orderNum) {
          return { error: 'Please provide either your phone number or order reference number.' };
        }
        let orders = db.getOrders();
        if (orderNum) {
          orders = orders.filter((o) => o.orderNumber.toLowerCase() === orderNum.toLowerCase());
        } else if (phone) {
          orders = db.getOrdersByCustomer(phone);
        }
        if (orders.length === 0) return { message: 'No orders found matching the criteria.' };
        return {
          count: orders.length,
          orders: orders.slice(0, 3).map((o) => ({
            orderNumber: o.orderNumber,
            status: o.orderStatus,
            total: `৳${o.total}`,
            items: o.items.map((i) => `${i.name} (x${i.quantity})`),
            payment: `${o.paymentMethod.toUpperCase()} (${o.paymentStatus})`,
            courier: o.courierName,
            trackingCode: o.courierTrackingCode,
          })),
        };
      }

      if (name === 'getOrderTracking') {
        const orderNum = args.orderNumber as string;
        const order = db.getOrderById(orderNum);
        if (!order) return { error: `Order ${orderNum} not found.` };
        return {
          orderNumber: order.orderNumber,
          status: order.orderStatus,
          courier: order.courierName || 'Partner Logistics',
          trackingCode: order.courierTrackingCode,
          rider: order.deliveryAgentName,
          riderPhone: order.deliveryAgentPhone,
          currentLocation: order.currentLocation,
          timeline: order.trackingEvents.map((e) => ({
            status: e.status,
            title: e.title,
            time: e.timestamp,
            location: e.location,
          })),
        };
      }

      if (name === 'getProduct') {
        const q = (args.query as string || '').toLowerCase();
        const matches = db.getProducts({ search: q, status: 'active' });
        if (matches.length === 0) return { message: `No active products found matching "${args.query}".` };
        return {
          found: matches.length,
          products: matches.slice(0, 3).map((p) => ({
            name: p.name,
            sku: p.sku,
            price: `৳${p.salePrice || p.price}`,
            originalPrice: p.salePrice ? `৳${p.price}` : undefined,
            stockStatus: p.stock > 0 ? `${p.stock} units available in stock` : 'Out of stock',
            brand: p.brandName,
            category: p.categoryName,
            rating: `${p.rating} / 5.0 (${p.reviewCount} reviews)`,
            url: `/product/${p.slug}`,
          })),
        };
      }

      if (name === 'getRewardBalance') {
        const phone = (args.customerPhone as string) || params.customerPhone;
        if (!phone) return { error: 'Please provide phone number to check reward balance.' };
        const customer = db.getCustomerByPhone(phone);
        if (!customer) return { message: 'Customer account not found for this phone number.' };
        return {
          customerName: customer.name,
          rewardPoints: customer.rewardPoints,
          cashValue: `৳${customer.rewardPoints} discount value`,
          tier: customer.tier,
          totalSpent: `৳${customer.totalSpent}`,
        };
      }

      if (name === 'getGiftEligibility') {
        const gifts = db.getGifts().filter((g) => g.isAvailable && g.stock > 0);
        let userPoints = 0;
        if (params.customerPhone) {
          const cust = db.getCustomerByPhone(params.customerPhone);
          if (cust) userPoints = cust.rewardPoints;
        }
        return {
          userPoints,
          gifts: gifts.map((g) => ({
            id: g.id,
            name: g.name,
            requiredPoints: g.requiredPoints,
            eligibleWithCurrentPoints: userPoints >= g.requiredPoints,
            stock: g.stock,
          })),
        };
      }

      if (name === 'getShippingFee') {
        const query = (args.areaOrCity as string || '').toLowerCase();
        const settings = db.getShippingSettings();
        const isOutside = query.includes('outside') || query.includes('chittagong') || query.includes('sylhet') || query.includes('rajshahi');
        if (isOutside) {
          return {
            destination: 'Outside Dhaka',
            charge: `৳${settings.outsideDhakaBaseRate}`,
            estimatedTime: '48 to 72 hours door-to-door delivery',
            freeShippingThreshold: `Free shipping on orders over ৳${settings.freeShippingThreshold}`,
          };
        }
        const matchedArea = settings.areas.find((a) => a.isActive && query.includes(a.name.toLowerCase()));
        return {
          destination: matchedArea ? matchedArea.name : 'Inside Dhaka',
          charge: `৳${matchedArea ? matchedArea.deliveryCharge : settings.dhakaBaseRate}`,
          estimatedTime: matchedArea ? `${matchedArea.estimatedDeliveryHours} hours delivery` : 'Same-day or next-day (within 24 hrs)',
          freeShippingThreshold: `Free shipping on orders over ৳${settings.freeShippingThreshold}`,
        };
      }

      if (name === 'createSupportTicket') {
        const ticket = db.createSupportTicket({
          customerName: (args.customerName as string) || params.customerName || 'Customer',
          customerPhone: (args.customerPhone as string) || params.customerPhone || '01700000000',
          subject: (args.subject as string) || 'Chatbot Escalation Ticket',
          description: (args.description as string) || 'Customer requested human support assistance.',
          category: ((args.category as unknown) || 'General') as 'General',
          priority: 'high',
        });
        return {
          success: true,
          ticketNumber: ticket.ticketNumber,
          status: ticket.status,
          message: `Ticket #${ticket.ticketNumber} opened. Our human support agents will follow up promptly.`,
        };
      }

      return { error: 'Unknown tool called' };
    } catch (err) {
      console.error(`Error executing tool ${name}:`, err);
      return { error: 'Failed to process request tool data' };
    }
  };

  // Check if Gemini API key is configured
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const systemInstruction = `You are ApexCommerce's official AI Customer Care Concierge.
You are fast, friendly, helpful, polite, and strictly truthful.
CRITICAL RULES:
1. NEVER invent product prices, stock, delivery charges, or customer order details.
2. Always execute the provided tools (getProduct, getCustomerOrder, getOrderTracking, getShippingFee, getRewardBalance, getGiftEligibility, createSupportTicket) to query real backend data before answering.
3. If a customer wants to speak with a human support agent or has an unresolved complaint, call createSupportTicket and inform them they can click "Chat with Agent" or call our hotline.
4. Keep answers clean, concise, formatted with clear markdown bullet points when displaying items or orders.
Customer Phone (if logged in): ${params.customerPhone || 'Guest / Not logged in'}
Customer Name: ${params.customerName || 'Valued Shopper'}`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: params.message,
        config: {
          systemInstruction,
          tools: [
            {
              functionDeclarations: [
                getProductTool,
                getCustomerOrderTool,
                getOrderTrackingTool,
                getShippingFeeTool,
                getRewardBalanceTool,
                getGiftEligibilityTool,
                createSupportTicketTool,
              ],
            },
          ],
        },
      });

      // Handle function calls if model requested
      const functionCalls = response.functionCalls;
      if (functionCalls && functionCalls.length > 0) {
        const toolResults: Array<{ name: string; response: Record<string, unknown> }> = [];
        for (const fc of functionCalls) {
          const result = executeTool(fc.name, (fc.args as Record<string, unknown>) || {});
          toolResults.push({ name: fc.name, response: result });
        }

        // Send tool results back to model for final customer answer
        const followUp = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: [
            { role: 'user', parts: [{ text: params.message }] },
            { role: 'model', parts: [{ functionCall: functionCalls[0] }] },
            {
              role: 'user',
              parts: [
                {
                  functionResponse: {
                    name: functionCalls[0].name,
                    response: toolResults[0].response,
                  },
                },
              ],
            },
          ],
          config: { systemInstruction },
        });

        const replyText = followUp.text || 'I have retrieved that information for you. Let me know if you need anything else!';
        return {
          reply: replyText,
          toolsUsed,
          shouldHandoverToAgent: params.message.toLowerCase().includes('agent') || params.message.toLowerCase().includes('human'),
        };
      }

      if (response.text) {
        return {
          reply: response.text,
          toolsUsed,
          shouldHandoverToAgent: params.message.toLowerCase().includes('agent') || params.message.toLowerCase().includes('human'),
        };
      }
    } catch (aiErr) {
      console.error('Gemini API call failed, using intelligent backend fallback:', aiErr);
    }
  }

  // Intelligent deterministic fallback using real database tools
  const lower = params.message.toLowerCase();

  if (lower.includes('track') || lower.includes('status') || lower.includes('where is my order') || lower.includes('order')) {
    const ordersRes = executeTool('getCustomerOrder', { customerPhone: params.customerPhone });
    if ('orders' in ordersRes && Array.isArray(ordersRes.orders) && ordersRes.orders.length > 0) {
      const ord = ordersRes.orders[0];
      return {
        reply: `Here is the status of your recent order **${ord.orderNumber}**:\n- **Status**: ${ord.status}\n- **Total**: ${ord.total}\n- **Items**: ${ord.items.join(', ')}\n- **Courier**: ${ord.courier || 'Steadfast Courier'} (${ord.trackingCode || 'Tracking active'})\n\nYou can track the live GPS route anytime on our **Live Tracking** page!`,
        toolsUsed: ['getCustomerOrder'],
      };
    }
    return {
      reply: 'To track your order, please provide your **Order Reference Number** (e.g., APX-2026-9041) or log in with your phone number.',
      toolsUsed: ['getCustomerOrder'],
    };
  }

  if (lower.includes('shipping') || lower.includes('delivery charge') || lower.includes('cost') || lower.includes('fee')) {
    const feeRes = executeTool('getShippingFee', { areaOrCity: lower });
    return {
      reply: `**ApexCommerce Delivery Rates**:\n- **Inside Dhaka**: ${feeRes.charge || '৳80'} (${feeRes.estimatedTime || 'within 12-24 hours'})\n- **Outside Dhaka**: ৳130 (within 48-72 hours nationwide)\n- **Free Shipping**: Available for orders over ৳50,000!\n- Every order includes live parcel updates and rider GPS telemetry.`,
      toolsUsed: ['getShippingFee'],
    };
  }

  if (lower.includes('reward') || lower.includes('points') || lower.includes('loyalty')) {
    if (params.customerPhone) {
      const rewRes = executeTool('getRewardBalance', { customerPhone: params.customerPhone });
      if ('rewardPoints' in rewRes) {
        return {
          reply: `Hello ${rewRes.customerName}! You currently have **${rewRes.rewardPoints} reward points** (${rewRes.cashValue}) in tier **${rewRes.tier}**.\nYou earn 5 points per ৳100 spent and can redeem them for discounts at checkout or claim free gadgets in our **Gift Center**!`,
          toolsUsed: ['getRewardBalance'],
        };
      }
    }
    return {
      reply: 'Our Loyalty Program awards **5 points for every ৳100 spent**. 1 point = ৳1 discount at checkout! You can also redeem points for 100% free tech in our **Gift Center**.',
      toolsUsed: ['getRewardBalance'],
    };
  }

  if (lower.includes('gift') || lower.includes('free')) {
    const giftsRes = executeTool('getGiftEligibility', {});
    const gifts = (giftsRes.gifts as Array<{ name: string; requiredPoints: number }>) || [];
    return {
      reply: `Explore our **Gift Center** (/gifts)! You can redeem free gifts using your points:\n` +
        gifts.slice(0, 3).map((g) => `- **${g.name}** (${g.requiredPoints} points)`).join('\n') +
        `\n\nVisit the Gifts page in the top menu to claim yours!`,
      toolsUsed: ['getGiftEligibility'],
    };
  }

  if (lower.includes('human') || lower.includes('agent') || lower.includes('support') || lower.includes('ticket')) {
    executeTool('createSupportTicket', {
      customerName: params.customerName || 'Valued Shopper',
      customerPhone: params.customerPhone || '01700000000',
      subject: 'Assistance requested via AI Chat',
      description: params.message,
      category: 'General',
    });
    return {
      reply: 'I have logged a support request for our customer care team. You can also click the **"Chat with Agent"** tab to speak with an active support agent right now, or call our direct phone hotline at **+880 9612-888999**.',
      toolsUsed: ['createSupportTicket'],
      shouldHandoverToAgent: true,
    };
  }

  // Product search fallback
  const prodRes = executeTool('getProduct', { query: params.message });
  if ('products' in prodRes && Array.isArray(prodRes.products) && prodRes.products.length > 0) {
    const prods = prodRes.products;
    return {
      reply: `Here are matching products from our authentic catalog:\n` +
        prods.map((p) => `- **${p.name}** — ${p.price} (${p.stockStatus}, Official Warranty)`).join('\n') +
        `\nWould you like more specifications or variant details for any of these?`,
      toolsUsed: ['getProduct'],
    };
  }

  return {
    reply: 'Hello! I am your ApexCommerce Assistant. I can check **product prices & stock**, provide **live parcel delivery tracking**, explain **shipping charges (৳80 in Dhaka / ৳130 outside)**, check your **loyalty points**, or connect you with our **live human support team**.',
    toolsUsed: [],
  };
}
