import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  X,
  Send,
  Sparkles,
  User,
  Headphones,
  Phone,
  ExternalLink,
  ChevronDown,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { ChatMessage, SupportContactSettings } from '../types';

export const ChatWidget: React.FC = () => {
  const { customer } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'ai' | 'agent' | 'contact'>('ai');
  const [contact, setContact] = useState<SupportContactSettings | null>(null);

  // AI Chat state
  const [aiInput, setAiInput] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiMessages, setAiMessages] = useState<
    Array<{ sender: 'user' | 'ai'; text: string; toolsUsed?: string[]; timestamp: string }>
  >([
    {
      sender: 'ai',
      text: 'Hello! I am your SuzitMart AI Concierge. I can look up live order statuses, check product availability, calculate Dhaka and nationwide delivery fees, or check your reward points balance. How can I help you today?',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  // Live Agent chat state
  const [agentMessages, setAgentMessages] = useState<ChatMessage[]>([]);
  const [agentInput, setAgentInput] = useState('');
  const [isAgentLoading, setIsAgentLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.getContactSettings().then((res) => setContact(res.contact || null));
  }, []);

  useEffect(() => {
    if (activeTab === 'agent' && isOpen) {
      api.getLiveChatMessages().then((res) => setAgentMessages(res.messages || []));
      const interval = setInterval(() => {
        api.getLiveChatMessages().then((res) => setAgentMessages(res.messages || []));
      }, 4000);
      return () => clearInterval(interval);
    }
  }, [activeTab, isOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aiMessages, agentMessages, activeTab]);

  const handleSendAiMessage = async (textToSend?: string) => {
    const text = (textToSend || aiInput).trim();
    if (!text || isAiLoading) return;

    const userMsg = {
      sender: 'user' as const,
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setAiMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setAiInput('');
    setIsAiLoading(true);

    try {
      const res = await api.sendAiChat({
        message: text,
        customerPhone: customer?.phone,
        customerName: customer?.name,
      });

      setAiMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: res.reply,
          toolsUsed: res.toolsUsed,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);

      if (res.shouldHandoverToAgent) {
        // Option to switch
      }
    } catch {
      setAiMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: 'I apologize, I encountered a temporary connection issue. Please feel free to switch to our Live Agent tab or call our phone helpline directly.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleSendAgentMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentInput.trim() || isAgentLoading) return;

    const text = agentInput.trim();
    setAgentInput('');
    setIsAgentLoading(true);

    try {
      const res = await api.sendLiveChatMessage({
        sender: 'customer',
        senderName: customer?.name || 'Shopper',
        text,
      });
      setAgentMessages((prev) => [...prev, res.message]);
    } catch (err) {
      console.error(err);
    } finally {
      setIsAgentLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {/* Closed Floating Launcher Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="relative group bg-gradient-to-tr from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white p-4 rounded-full shadow-2xl transition-all duration-200 hover:scale-105 flex items-center justify-center cursor-pointer"
        >
          <span className="absolute -top-1 -right-1 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
          </span>
          <MessageSquare className="w-6 h-6" />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-300 ease-in-out whitespace-nowrap pl-0 group-hover:pl-2 text-xs font-bold">
            Chat with AI & Agents
          </span>
        </button>
      )}

      {/* Expanded Chat Box */}
      {isOpen && (
        <div className="w-[92vw] sm:w-[420px] h-[580px] max-h-[85vh] bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-5 duration-200">
          {/* Header */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-4 text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 font-bold">
                {activeTab === 'ai' ? <Sparkles className="w-5 h-5 text-indigo-300" /> : <Headphones className="w-5 h-5 text-emerald-400" />}
              </div>
              <div>
                <h3 className="font-bold text-sm text-white flex items-center gap-1.5">
                  {activeTab === 'ai' ? 'SuzitMart AI Concierge' : activeTab === 'agent' ? 'Human Care Specialist' : 'Direct Channels'}
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                </h3>
                <p className="text-[11px] text-slate-300">
                  {customer ? `Logged in: ${customer.name}` : 'Welcome Guest Shopper'}
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1.5 text-slate-300 hover:text-white rounded-full hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-slate-200 bg-slate-50 text-xs font-semibold">
            <button
              onClick={() => setActiveTab('ai')}
              className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'ai'
                  ? 'bg-white text-indigo-600 border-b-2 border-indigo-600'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Support</span>
            </button>
            <button
              onClick={() => setActiveTab('agent')}
              className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'agent'
                  ? 'bg-white text-indigo-600 border-b-2 border-indigo-600'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Live Staff</span>
            </button>
            <button
              onClick={() => setActiveTab('contact')}
              className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'contact'
                  ? 'bg-white text-indigo-600 border-b-2 border-indigo-600'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Hotline & WA</span>
            </button>
          </div>

          {/* Chat Body: Tab 1 (AI Support) */}
          {activeTab === 'ai' && (
            <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50/50">
              {/* Messages scroll area */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3.5 text-sm">
                {aiMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl p-3 shadow-xs ${
                        msg.sender === 'user'
                          ? 'bg-indigo-600 text-white rounded-br-none'
                          : 'bg-white text-slate-800 border border-slate-200/80 rounded-bl-none'
                      }`}
                    >
                      <div className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-line font-normal">
                        {msg.text}
                      </div>

                      {/* Tools executed pill */}
                      {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] uppercase font-bold text-slate-600">Database Tools:</span>
                          {msg.toolsUsed.map((tool, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-indigo-100"
                            >
                              <CheckCircle2 className="w-2.5 h-2.5 text-indigo-600" />
                              {tool}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1 px-1">{msg.timestamp}</span>
                  </div>
                ))}

                {isAiLoading && (
                  <div className="flex items-center gap-2 text-xs text-slate-700 bg-white p-3 rounded-2xl w-fit border border-slate-200">
                    <Sparkles className="w-4 h-4 text-indigo-600 animate-spin" />
                    <span>SuzitMart AI is querying database tools...</span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Fast Prompt Chips */}
              <div className="p-2 bg-white border-t border-slate-100 overflow-x-auto flex gap-1.5 no-scrollbar">
                <button
                  onClick={() => handleSendAiMessage('Track my latest order status')}
                  className="text-[11px] bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 font-medium px-2.5 py-1 rounded-full whitespace-nowrap transition-colors"
                >
                  📦 Track my order
                </button>
                <button
                  onClick={() => handleSendAiMessage('What are the shipping charges in Dhaka vs outside Dhaka?')}
                  className="text-[11px] bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 font-medium px-2.5 py-1 rounded-full whitespace-nowrap transition-colors"
                >
                  🚚 Delivery rates
                </button>
                <button
                  onClick={() => handleSendAiMessage('How many reward points do I have and how do I redeem?')}
                  className="text-[11px] bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 font-medium px-2.5 py-1 rounded-full whitespace-nowrap transition-colors"
                >
                  ⭐ Reward points
                </button>
                <button
                  onClick={() => handleSendAiMessage('What free gifts are available in the Gift Center?')}
                  className="text-[11px] bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 font-medium px-2.5 py-1 rounded-full whitespace-nowrap transition-colors"
                >
                  🎁 Free gifts
                </button>
              </div>

              {/* Input Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendAiMessage();
                }}
                className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  placeholder="Ask anything about products, tracking, or fees..."
                  className="flex-1 bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={!aiInput.trim() || isAiLoading}
                  className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white p-2.5 rounded-xl transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}

          {/* Chat Body: Tab 2 (Live Human Support) */}
          {activeTab === 'agent' && (
            <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50/50">
              <div className="p-2.5 bg-emerald-50 border-b border-emerald-100 text-xs text-emerald-800 flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  <Headphones className="w-4 h-4 text-emerald-600" />
                  Live Human Support Queue
                </span>
                <span className="text-[10px] text-emerald-600">Response time: ~2 min</span>
              </div>

              <div className="flex-1 p-4 overflow-y-auto space-y-3 text-sm">
                {agentMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.sender === 'customer' ? 'items-end' : 'items-start'}`}
                  >
                    <span className="text-[10px] font-semibold text-slate-600 mb-0.5 px-1">{msg.senderName}</span>
                    <div
                      className={`max-w-[85%] rounded-2xl p-3 shadow-xs ${
                        msg.sender === 'customer'
                          ? 'bg-emerald-600 text-white rounded-br-none'
                          : 'bg-white text-slate-800 border border-slate-200 rounded-bl-none'
                      }`}
                    >
                      <p className="text-xs leading-relaxed">{msg.text}</p>
                    </div>
                    <span className="text-[10px] text-slate-500 mt-0.5 px-1">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              <form onSubmit={handleSendAgentMessage} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
                <input
                  type="text"
                  value={agentInput}
                  onChange={(e) => setAgentInput(e.target.value)}
                  placeholder="Type message to live agent..."
                  className="flex-1 bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={!agentInput.trim() || isAgentLoading}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white p-2.5 rounded-xl transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}

          {/* Chat Body: Tab 3 (Direct Hotlines) */}
          {activeTab === 'contact' && contact && (
            <div className="flex-1 p-5 overflow-y-auto space-y-4 text-xs">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-center space-y-2">
                <h4 className="font-bold text-slate-900 text-sm">Need Instant Phone Assistance?</h4>
                <p className="text-slate-500 leading-relaxed">
                  Our customer care representatives in Dhaka are available {contact.supportHours}.
                </p>
                <a
                  href={`tel:${contact.phoneNumber}`}
                  className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl font-bold text-xs shadow-md transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  <span>Call {contact.phoneNumber}</span>
                </a>
              </div>

              <div className="space-y-2.5">
                <h5 className="font-bold text-slate-900 uppercase text-[11px] tracking-wider">Social Chat Channels</h5>
                <a
                  href={`https://wa.me/${contact.whatsappNumber.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 transition-colors"
                >
                  <span className="font-semibold flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                    WhatsApp Business Order Desk
                  </span>
                  <ExternalLink className="w-4 h-4 text-emerald-600" />
                </a>

                <a
                  href={contact.messengerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between p-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 transition-colors"
                >
                  <span className="font-semibold flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                    Official Facebook Messenger
                  </span>
                  <ExternalLink className="w-4 h-4 text-blue-600" />
                </a>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-600 space-y-1">
                <p className="font-bold text-slate-900">Flagship Experience Center:</p>
                <p>{contact.physicalAddress}</p>
                <p className="text-[11px] text-slate-500">Email: {contact.email}</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
