import React, { useState, useEffect } from 'react';
import {
  Headphones,
  Phone,
  MessageCircle,
  Mail,
  Clock,
  MapPin,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Send,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { SupportContactSettings, SupportTicket } from '../types';
import { trackMetaEvent } from '../utils/metaPixel';
import { trackGaEvent } from '../utils/googleAnalytics';

export const SupportView: React.FC = () => {
  const { customer } = useAuth();

  const [contact, setContact] = useState<SupportContactSettings | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  // Ticket form state
  const [customerName, setCustomerName] = useState(customer?.name || '');
  const [customerPhone, setCustomerPhone] = useState(customer?.phone || '');
  const [orderId, setOrderId] = useState('');
  const [category, setCategory] = useState<SupportTicket['category']>('Order');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submittedTicket, setSubmittedTicket] = useState<SupportTicket | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // FAQ state
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    api.getContactSettings().then((res) => setContact(res.contact || null));
    api.getTickets().then((res) => {
      if (customer?.phone) {
        setTickets(res.tickets.filter((t) => t.customerPhone === customer.phone));
      }
    });
  }, [customer]);

  useEffect(() => {
    if (customer) {
      if (!customerName) setCustomerName(customer.name);
      if (!customerPhone) setCustomerPhone(customer.phone);
    }
  }, [customer]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName || !customerPhone || !subject || !description) return;

    setIsSubmitting(true);
    try {
      const res = await api.createTicket({
        customerName,
        customerPhone,
        orderId: orderId.trim() || undefined,
        category,
        subject,
        description,
        priority: 'medium',
      });
      if (res.success) {
        trackMetaEvent(
          'Lead',
          { content_name: subject, content_category: category },
          { fullName: customerName, phone: customerPhone }
        ).catch(() => {});
        trackGaEvent('generate_lead', {
          lead_source: 'Support Ticket',
          category,
        }).catch(() => {});
        setSubmittedTicket(res.ticket);
        setTickets((prev) => [res.ticket, ...prev]);
        setSubject('');
        setDescription('');
      }
    } catch {
      alert('Failed to submit ticket. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const faqs = [
    {
      q: 'What are your delivery charges and delivery times in Dhaka?',
      a: 'Inside Dhaka, standard express delivery is ৳80 and arrives within 12 to 24 hours. Outside Dhaka, nationwide delivery is ৳130 and arrives within 48 to 72 hours. All orders above ৳50,000 qualify for 100% free delivery.',
    },
    {
      q: 'How does the 7-day replacement warranty work?',
      a: 'If your hardware encounters any manufacturing defect within 7 days of parcel reception, our courier will collect the unit from your address free of charge in Dhaka, verify the serial seal, and replace it with a brand new unit.',
    },
    {
      q: 'How do I redeem my loyalty reward points for free gifts?',
      a: 'Every ৳100 spent earns 5 points. You can visit our Gift Center (/gifts) to claim brand new chargers, cables, or mechanical accessories for 0 Taka once you reach the required points threshold!',
    },
    {
      q: 'Can I inspect my parcel before paying with Cash on Delivery?',
      a: 'Yes! Our delivery riders allow you to open the outer transit box and inspect the brand seal and box condition before completing payment.',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto">
          <Headphones className="w-6 h-6" />
        </div>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">Customer Care & Support Concierge</h1>
        <p className="text-xs text-slate-500">
          Our specialized hardware support agents and AI Concierge are active 7 days a week.
        </p>
      </div>

      {/* Direct Contact Channels Grid */}
      {contact && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-3 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Phone className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-sm text-slate-900">Direct Phone Helpline</h3>
              <p className="text-xs text-slate-500">Instant answers from Dhaka customer service desk</p>
            </div>
            <div>
              <a
                href={`tel:${contact.phoneNumber}`}
                className="inline-flex items-center gap-2 text-indigo-600 hover:text-indigo-800 font-bold text-sm"
              >
                <span>{contact.phoneNumber}</span>
                <span className="text-xs">({contact.supportHours})</span>
              </a>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-3 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <MessageCircle className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-sm text-slate-900">WhatsApp Business Desk</h3>
              <p className="text-xs text-slate-500">Send photos of receipts, queries, or address changes</p>
            </div>
            <div>
              <a
                href={`https://wa.me/${contact.whatsappNumber.replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-emerald-600 hover:text-emerald-700 font-bold text-sm"
              >
                <span>WhatsApp: {contact.whatsappNumber}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-3 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <MapPin className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-sm text-slate-900">Dhaka Flagship Center</h3>
              <p className="text-xs text-slate-500">{contact.physicalAddress}</p>
            </div>
            <div>
              <span className="text-xs text-slate-400">Email: {contact.email}</span>
            </div>
          </div>
        </div>
      )}

      {/* Main Row: Submit Ticket + FAQ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left: Submit Support Ticket Form */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <h2 className="text-xl font-black text-slate-900">Submit Official Support Ticket</h2>
            <p className="text-xs text-slate-500 mt-1">
              Guaranteed response within 4 business hours with ticket tracking.
            </p>
          </div>

          {submittedTicket ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="font-extrabold text-base text-emerald-950">
                Ticket #{submittedTicket.ticketNumber} Opened Successfully!
              </h3>
              <p className="text-xs text-emerald-700 max-w-sm mx-auto">
                Our support team has received your ticket regarding &ldquo;{submittedTicket.subject}&rdquo;. We will review your account history and contact your phone number promptly.
              </p>
              <button
                onClick={() => setSubmittedTicket(null)}
                className="bg-emerald-600 text-white text-xs font-bold px-5 py-2.5 rounded-xl hover:bg-emerald-700 transition-colors"
              >
                Submit Another Request
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitTicket} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Your Full Name *</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Tanvir Ahmed"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Contact Phone *</label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="01700112233"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Issue Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:border-indigo-500"
                  >
                    <option value="Order">Order Status / Delivery</option>
                    <option value="Product">Product Specifications</option>
                    <option value="Payment">Payment / bKash Verification</option>
                    <option value="Refund">Return & Warranty Claim</option>
                    <option value="General">General Inquiry</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Order Reference (Optional)</label>
                  <input
                    type="text"
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    placeholder="e.g. APX-2026-9041"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Subject Summary *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Inquiring about delivery schedule to Dhanmondi"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Detailed Explanation *</label>
                <textarea
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide all relevant details so our team can resolve your inquiry on first contact..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2 text-xs shadow-md transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'Opening Ticket...' : 'Submit Support Ticket'}</span>
              </button>
            </form>
          )}
        </div>

        {/* Right: FAQs */}
        <div className="lg:col-span-5 space-y-4">
          <h2 className="text-xl font-black text-slate-900">Frequently Asked Questions</h2>
          <div className="space-y-3">
            {faqs.map((faq, idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden transition-colors"
              >
                <button
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="w-full p-4 text-left flex items-center justify-between text-xs font-bold text-slate-900 hover:text-indigo-600 cursor-pointer"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      openFaq === idx ? 'rotate-180 text-indigo-600' : ''
                    }`}
                  />
                </button>
                {openFaq === idx && (
                  <div className="p-4 pt-0 text-xs text-slate-600 leading-relaxed border-t border-slate-50">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
