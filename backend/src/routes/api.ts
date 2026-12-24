import { Router } from 'express';
import {
  handleAddGroupCartItem,
  handleClearChatHistory,
  handleCreateGroupCart,
  handleGenieChatStream,
  handleGetChatHistory,
  handleGetGroupCart,
  handleGetUsual,
  handleMergeGroupCart,
  handleTimeOfDay,
  handleUserOrdersStream,
} from '../controllers/agentController.js';
import {
  handleEvalToken,
  handleGetProfile,
  handleLogin,
  handleMeta,
  handleSignup,
  handleUpdateProfile,
} from '../controllers/authController.js';
import { handleGetMenu, handleSearchRestaurants } from '../controllers/catalogController.js';
import {
  handleAcknowledgePreview,
  handleAddToCart,
  handleCancelOrder,
  handleClearCart,
  handleGetConfirmation,
  handleListOrders,
  handleOrderStream,
  handlePlaceOrder,
  handlePreviewOrder,
  handleRemoveCartItem,
  handleTrackOrder,
  handleUpdateCartItem,
  handleViewCart,
} from '../controllers/commerceController.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';

export const apiRouter = Router();

// Meta & Eval Token
apiRouter.get('/meta', handleMeta);
apiRouter.post('/eval/token', handleEvalToken);

// Auth & Profile
apiRouter.post('/auth/signup', handleSignup);
apiRouter.post('/auth/login', handleLogin);
apiRouter.get('/profile', requireAuth, handleGetProfile);
apiRouter.patch('/profile', requireAuth, handleUpdateProfile);

// Catalog (guest browseable, safety-aware when signed in)
apiRouter.get('/restaurants', optionalAuth, handleSearchRestaurants);
apiRouter.get('/restaurants/:id/menu', optionalAuth, handleGetMenu);

// Cart (per authenticated user)
apiRouter.get('/cart', requireAuth, handleViewCart);
apiRouter.post('/cart/items', requireAuth, handleAddToCart);
apiRouter.patch('/cart/items/:dishId', requireAuth, handleUpdateCartItem);
apiRouter.delete('/cart/items/:dishId', requireAuth, handleRemoveCartItem);
apiRouter.delete('/cart', requireAuth, handleClearCart);

// Orders
apiRouter.post('/orders/preview', requireAuth, handlePreviewOrder);
apiRouter.get('/orders/confirmations/:id', requireAuth, handleGetConfirmation);
apiRouter.post('/orders/confirm-step', requireAuth, handleAcknowledgePreview);
apiRouter.post('/orders', requireAuth, handlePlaceOrder);
apiRouter.get('/orders', requireAuth, handleListOrders);
apiRouter.get('/orders/stream', requireAuth, handleUserOrdersStream);
apiRouter.get('/orders/:id', requireAuth, handleTrackOrder);
apiRouter.get('/orders/:id/stream', requireAuth, handleOrderStream);
apiRouter.post('/orders/:id/cancel', requireAuth, handleCancelOrder);

// Genie AI Chat
apiRouter.post('/chat/stream', requireAuth, handleGenieChatStream);
apiRouter.get('/chat/history', requireAuth, handleGetChatHistory);
apiRouter.delete('/chat/history', requireAuth, handleClearChatHistory);

// Extras: Order memory, time-of-day suggestions, group carts
apiRouter.get('/extras/usual', requireAuth, handleGetUsual);
apiRouter.get('/extras/suggestions', requireAuth, handleTimeOfDay);
apiRouter.post('/group-carts', requireAuth, handleCreateGroupCart);
apiRouter.get('/group-carts/:shareCode', handleGetGroupCart);
apiRouter.post('/group-carts/:shareCode/items', handleAddGroupCartItem);
apiRouter.post('/group-carts/:shareCode/merge', requireAuth, handleMergeGroupCart);
