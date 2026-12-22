// The six ready shops, as the street shows them. Ids, names, kinds and stages must say the same as apps/api/src/templates.ts.
export const shops = [
  {
    template: 'coaching',
    name: 'Bright Steps Coaching',
    awning: ['rose', 'whitewash'],
    kinds: [
      { plural: 'Monthly Students', stages: ['New Lead', 'Demo Scheduled', 'Demo Completed', 'Awaiting Decision', 'Follow Up', 'Enrolled', 'Payment Pending', 'Active', 'Cancelled', 'Declined'] },
      { plural: 'Crash Course Students', stages: ['New Lead', 'Demo Scheduled', 'Demo Completed', 'Follow Up', 'Enrolled', 'Payment Pending', 'Course Ongoing', 'Completed', 'Cancelled', 'Declined'] },
      { plural: 'School Workshop Leads', stages: ['New Lead', 'Contacted Principal', 'Proposal Sent', 'Negotiation', 'Follow Up', 'Signed', 'Invoice Sent', 'Workshop Completed', 'Lost'] },
    ],
  },
  {
    template: 'salon',
    name: 'Naya Look Salon',
    awning: ['bottle', 'whitewash'],
    kinds: [
      { plural: 'Appointments', stages: ['New Request', 'Confirmed', 'Visited', 'Rebook', 'No Show'] },
      { plural: 'Bridal Bookings', stages: ['New Enquiry', 'Trial Booked', 'Quote Sent', 'Advance Paid', 'Completed', 'Lost'] },
    ],
  },
  {
    template: 'gym',
    name: 'Loha Gym',
    awning: ['marigold', 'night'],
    kinds: [
      { plural: 'Free Trials', stages: ['New Lead', 'Trial Booked', 'Trial Done', 'Thinking', 'Joined', 'Lost'] },
      { plural: 'Members', stages: ['Active', 'Renewal Due', 'Renewed', 'Left'] },
    ],
  },
  {
    template: 'clinic',
    name: 'Sahaj Clinic',
    awning: ['sky', 'bottle'],
    kinds: [{ plural: 'Patients', stages: ['New Enquiry', 'Visit Booked', 'Visited', 'Follow Up', 'Closed', 'No Show'] }],
  },
  {
    template: 'bakery',
    name: 'Meetha Bakery',
    awning: ['rose', 'whitewash'],
    kinds: [
      { plural: 'Cake Orders', stages: ['New Order', 'Design Agreed', 'Advance Paid', 'Baking', 'Ready', 'Delivered', 'Cancelled'] },
      { plural: 'Bulk Orders', stages: ['New Enquiry', 'Tasting', 'Quote Sent', 'Confirmed', 'Delivered', 'Lost'] },
    ],
  },
  {
    template: 'repairs',
    name: 'Theek Karo Repairs',
    awning: ['sky', 'whitewash'],
    kinds: [
      { plural: 'Repair Jobs', stages: ['New Call', 'Visit Booked', 'Quote Given', 'Approved', 'Repairing', 'Ready', 'Paid', 'Not Repairable'] },
      { plural: 'Yearly Contracts', stages: ['New Enquiry', 'Site Visit', 'Offer Sent', 'Signed', 'Renewal Due', 'Lost'] },
    ],
  },
] as const
