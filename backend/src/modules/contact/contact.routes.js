import { Router } from 'express';
import { authenticateToken, requireRoles } from '../../middleware/auth.middleware';
import { REGEX_PATTERNS } from '../../utils/registrationValidation';

const router = Router();

// Public contact form submission
router.post('/', (req, res) => {
  try {
    const { name, email, subject, category, message, website_honeypot } = req.body;
    if (website_honeypot) {
      return res.status(400).json({ success: false, message: 'Invalid submission.' });
    }
    if (!name || !String(name).trim() || !email || !String(email).trim() || !message || !String(message).trim()) {
      return res.status(400).json({ success: false, message: 'Name, email, and message are required.' });
    }
    const trimmedEmail = String(email).trim().toLowerCase();
    if (!REGEX_PATTERNS.email.test(trimmedEmail)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }

    if (!dbStore.collection.contactTickets) dbStore.collection.contactTickets = [];
    const year = new Date().getFullYear();
    const seq = String(dbStore.collection.contactTickets.length + 1).padStart(5, '0');
    const ticketId = `TKT-${year}-${seq}`;
    const now = new Date().toISOString();

    const ticket = {
      _id: ticketId,
      ticketId,
      name: String(name).trim(),
      email: trimmedEmail,
      subject: String(subject || category || 'General Inquiry').trim(),
      message: String(message).trim(),
      status: 'New',
      replies: [],
      createdAt: now,
      updatedAt: now,
    };

    dbStore.collection.contactTickets.unshift(ticket);

    // Notify Admins
    (dbStore.collection.users || [])
      .filter((u) => (u.roles || []).includes('admin'))
      .forEach((adm) => {
        dbStore.collection.notifications.unshift({
          _id: `notif_${Date.now()}_tkt_${adm._id}`,
          userId: adm._id,
          title: `New Contact Ticket: ${ticketId}`,
          message: `${ticket.name} (${ticket.email}) submitted: ${ticket.subject}`,
          type: 'info',
          link: '/contact-messages',
          isRead: false,
          createdAt: now,
        });
      });

    dbStore.save();
    return res.status(201).json({ success: true, ticketId, ticket });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// Admin Contact Messages Inbox
router.get('/tickets', authenticateToken, requireRoles('admin'), (req, res) => {
  const tickets = dbStore.collection.contactTickets || [];
  return res.json({ success: true, count: tickets.length, tickets });
});

router.patch('/tickets/:id/status', authenticateToken, requireRoles('admin'), (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const ticket = (dbStore.collection.contactTickets || []).find((t) => t._id === id || t.ticketId === id);
  if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found.' });
  ticket.status = status || ticket.status;
  ticket.updatedAt = new Date().toISOString();
  dbStore.save();
  return res.json({ success: true, ticket });
});

router.post('/tickets/:id/reply', authenticateToken, requireRoles('admin'), (req, res) => {
  const { id } = req.params;
  const { message } = req.body;
  if (!message || !String(message).trim()) {
    return res.status(400).json({ success: false, message: 'Reply message is required.' });
  }
  const ticket = (dbStore.collection.contactTickets || []).find((t) => t._id === id || t.ticketId === id);
  if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found.' });

  const now = new Date().toISOString();
  const reply = {
    _id: `trep_${Date.now()}`,
    adminId: req.user._id,
    adminName: req.user.fullName || 'Admin',
    message: String(message).trim(),
    createdAt: now,
  };
  if (!Array.isArray(ticket.replies)) ticket.replies = [];
  ticket.replies.push(reply);
  ticket.status = 'In progress';
  ticket.updatedAt = now;
  dbStore.save();

  return res.json({ success: true, message: 'Reply recorded in app.', ticket, reply });
});

export default router;
