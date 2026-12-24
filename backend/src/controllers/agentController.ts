import type { NextFunction, Response } from 'express';
import { z } from 'zod';
import { runGenieTurn } from '../agent/genieAgent.js';
import { confirmationGate } from '../agent/confirmationGate.js';
import { getRepository } from '../db/index.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import {
  addItemToGroupCart,
  createGroupCart,
  getGroupCart,
  getTimeOfDaySuggestions,
  getUserUsual,
  mergeGroupCartIntoUserCart,
} from '../services/extrasService.js';
import { orderSimulator } from '../simulator/orderSimulator.js';

const ChatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  sessionId: z.string().min(1).max(100).default('default'),
});

export async function handleGenieChatStream(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = ChatRequestSchema.parse(req.body);
    const user = req.user!;
    const bearerToken = req.bearerToken!;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const write = (payload: unknown) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      await runGenieTurn({
        user,
        bearerToken,
        sessionId: input.sessionId,
        userMessage: input.message,
        onEvent: (event) => write(event),
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Genie encountered a temporary error.';
      console.error('[chat] stream error:', errMsg);
      const fallback = `Sorry, I hit a quick snag (${errMsg.slice(0, 140)}). No order was placed — please try again!`;
      write({ type: 'text-delta', delta: fallback });
      write({ type: 'error', code: 'AGENT_ERROR', message: fallback });
    } finally {
      if (!res.writableEnded) {
        res.write('data: [DONE]\n\n');
        res.end();
      }
    }
  } catch (err) {
    next(err);
  }
}

export async function handleGetChatHistory(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : 'default';
    const messages = await getRepository().listChatMessages(req.user!.id, sessionId, 60);
    res.json({ sessionId, messages });
  } catch (err) {
    next(err);
  }
}

export async function handleClearChatHistory(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : 'default';
    await getRepository().clearChatSession(req.user!.id, sessionId);
    confirmationGate.invalidate(req.user!.id, sessionId);
    res.json({ ok: true, sessionId });
  } catch (err) {
    next(err);
  }
}

/**
 * Persistent SSE channel that pushes live order simulator updates into the chat.
 */
export async function handleUserOrdersStream(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const write = (payload: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: order_update\ndata: ${JSON.stringify(payload)}\n\n`);
      }
    };

    res.write(': connected\n\n');

    const unsubscribe = orderSimulator.subscribe(req.user!.id, (evt) => {
      write(evt);
    });

    const keepAlive = setInterval(() => {
      if (!res.writableEnded) res.write(': ping\n\n');
    }, 15000);

    req.on('close', () => {
      clearInterval(keepAlive);
      unsubscribe();
      res.end();
    });
  } catch (err) {
    next(err);
  }
}

// --- Extras controllers ---
export async function handleGetUsual(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.json(await getUserUsual(req.user!.id));
  } catch (err) {
    next(err);
  }
}

export async function handleTimeOfDay(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.json(await getTimeOfDaySuggestions(req.user!.id));
  } catch (err) {
    next(err);
  }
}

const CreateGroupCartSchema = z.object({ title: z.string().max(80).optional() });
const AddGroupItemSchema = z.object({
  dish_id: z.string().min(1),
  added_by_name: z.string().min(1).max(60),
  quantity: z.number().int().min(1).max(20).optional(),
});

export async function handleCreateGroupCart(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = CreateGroupCartSchema.parse(req.body ?? {});
    res.status(201).json(await createGroupCart(req.user!.id, input.title));
  } catch (err) {
    next(err);
  }
}

export async function handleGetGroupCart(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.json(await getGroupCart(String(req.params.shareCode)));
  } catch (err) {
    next(err);
  }
}

export async function handleAddGroupCartItem(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const input = AddGroupItemSchema.parse(req.body);
    res.status(201).json(
      await addItemToGroupCart({
        shareCode: String(req.params.shareCode),
        dishId: input.dish_id,
        addedByName: input.added_by_name,
        quantity: input.quantity,
      })
    );
  } catch (err) {
    next(err);
  }
}

export async function handleMergeGroupCart(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    res.json(await mergeGroupCartIntoUserCart(req.user!.id, String(req.params.shareCode)));
  } catch (err) {
    next(err);
  }
}
