// The six businesses people can start from or try as a demo. All of them, and everyone in them, are made up.
import type { Draft, FieldType } from './blueprint.ts'
import type { Trigger } from './rule.ts'
import type { DraftSite } from './site.ts'

type Kind = Draft['objects'][number]
type Section = DraftSite['sections'][number]
// For a demo only: gives leads to the guest. What it "already did" are the leads in `stage`, or in the first stage for "created".
type ReadyRule = { list: string; type: Trigger['type']; stage?: string; days?: number }
export type Template = { id: string; name: string; about: string; draft: Draft; site: DraftSite; rules: ReadyRule[] }

// `leads` are per stage, with values in the order of `fields`. A field for a teammate comes last and has no value here.
// A date is written as days from today, such as +2 or -3, and becomes a real one in start.ts.
const kind = (name: string, plural: string, fields: Record<string, FieldType | string[]>, stages: string[], leads: Record<string, string[][]>): Kind => ({
  name,
  plural,
  fields: Object.entries(fields).map(([name, type]) => (typeof type === 'string' ? { name, type, options: [] } : { name, type: 'choice', options: type })),
  stages,
  samples: Object.entries(leads).flatMap(([stage, rows]) => rows.map((row) => ({ stage, values: row.map((value, i) => ({ field: Object.keys(fields)[i]!, value })) }))),
})

type Item = [title: string, text: string]
const part = (kind: Section['kind'], heading: string, text: string, ...items: Item[]): Section => ({ kind, heading, text, items: items.map(([title, text]) => ({ title, text })), form: null })
const form = (heading: string, text: string, { name, stages }: Kind, fields: string[], button: string): Section => ({ kind: 'form', heading, text, items: [], form: { recordType: name, stage: stages[0]!, fields, button } })

function coaching(): Template {
  const students = kind(
    'Monthly Student',
    'Monthly Students',
    { Name: 'text', 'Parent Name': 'text', Phone: 'phone', 'Child Class': ['Class 8', 'Class 9', 'Class 10'], Subject: ['Maths', 'Science', 'Both'], 'Demo Date': 'date', 'Monthly Fee': 'money', Teacher: 'person' },
    ['New Lead', 'Demo Scheduled', 'Demo Completed', 'Awaiting Decision', 'Follow Up', 'Enrolled', 'Payment Pending', 'Declined'],
    {
      'New Lead': [['Ananya Iyer', 'Lakshmi Iyer', '98224 41907', 'Class 10', 'Maths']],
      'Demo Scheduled': [
        ['Kabir Shaikh', 'Nasreen Shaikh', '98901 27364', 'Class 10', 'Both', '+1', '4500'],
        ['Tanvi Deshpande', 'Sameer Deshpande', '98507 61283', 'Class 8', 'Maths', '+2', '2500'],
      ],
      'Demo Completed': [['Rohit Kumar', 'Anita Kumar', '98812 50476', 'Class 8', 'Maths', '-1', '2500']],
      'Awaiting Decision': [['Dev Pawar', 'Sunil Pawar', '98230 78145', 'Class 10', 'Both', '-3', '4500']],
      'Follow Up': [
        ['Sneha Patel', 'Manish Patel', '98603 92518', 'Class 9', 'Science', '-6', '2500'],
        ['Nikhil Gaikwad', 'Savita Gaikwad', '98225 30864', 'Class 8', 'Both', '-8', '4500'],
      ],
      Enrolled: [['Zoya Khan', 'Imran Khan', '98906 14739', 'Class 9', 'Both', '-20', '4500']],
      'Payment Pending': [['Omkar Bhosale', 'Rekha Bhosale', '98811 65203', 'Class 10', 'Maths', '-41', '2500']],
      Declined: [['Ira Kelkar', 'Mohan Kelkar', '98509 83127', 'Class 9', 'Maths', '-15', '2500']],
    },
  )
  const crash = kind(
    'Crash Course Student',
    'Crash Course Students',
    { Name: 'text', 'Parent Name': 'text', Phone: 'phone', Subject: ['Maths', 'Science', 'Both'], 'Demo Date': 'date', 'Course Fee': 'money', Teacher: 'person' },
    ['New Lead', 'Demo Scheduled', 'Demo Completed', 'Follow Up', 'Enrolled', 'Payment Pending', 'Completed', 'Declined'],
    {
      'New Lead': [['Aditi Sawant', 'Prakash Sawant', '98227 09631', 'Both']],
      'Demo Scheduled': [['Yash Thorat', 'Vaishali Thorat', '98605 47192', 'Maths', '+3', '6000']],
      'Demo Completed': [['Vikram Singh', 'Geeta Singh', '98903 82640', 'Maths', '-2', '6000']],
      'Follow Up': [['Fatima Ansari', 'Rehana Ansari', '98814 36075', 'Science', '-7', '6000']],
      Enrolled: [['Pooja Rao', 'Ramesh Rao', '98232 95418', 'Science', '-12', '6000']],
      Completed: [['Karan Mehta', 'Sonia Mehta', '98501 20786', 'Both', '-300', '6000']],
    },
  )
  const workshops = kind(
    'School Workshop Lead',
    'School Workshop Leads',
    { 'School Name': 'text', 'Principal Name': 'text', Phone: 'phone', Email: 'email', 'Workshop Date': 'date', Price: 'money', Teacher: 'person' },
    ['New Lead', 'Contacted Principal', 'Proposal Sent', 'Follow Up', 'Signed', 'Invoice Sent', 'Workshop Completed', 'Lost'],
    {
      'New Lead': [['Sahyadri School', 'Mrs. Phadke', '98228 53170', 'office@sahyadri.example', '+24']],
      'Contacted Principal': [['Nav Jyoti Vidyalaya', 'Mr. Kamble', '98907 16492', 'principal@navjyoti.example', '+31']],
      'Proposal Sent': [['St. Mary’s High', 'Mr. Thomas', '98602 74938', 'principal@stmarys.example', '+17', '8000']],
      Signed: [['Green Valley School', 'Ms. Kapoor', '98815 08263', 'kapoor@greenvalley.example', '+9', '10000']],
      'Invoice Sent': [['Riverside Academy', 'Mr. Nene', '98236 41957', 'accounts@riverside.example', '-4', '8000']],
    },
  )
  return {
    id: 'coaching',
    name: 'Bright Steps Coaching',
    about: 'A coaching class that gives a free demo before anyone pays, and also teaches at schools.',
    draft: { name: 'Bright Steps CRM', objects: [students, crash, workshops] },
    site: {
      title: 'Bright Steps Coaching',
      colour: '#2457C5',
      style: 'calm',
      sections: [
        part('hero', 'Maths and Science for Class 8 to 10', 'Bright Steps Coaching is in Kothrud, Pune. We teach CBSE and State Board students in batches of at most 12.', ['Small batches', 'At most 12 students'], ['Timings', '4 pm to 8 pm, Monday to Saturday'], ['Open since', '2016']),
        part('cards', 'What we teach', '', ['Maths', 'For Class 8, 9 and 10, CBSE and State Board.'], ['Science', 'For Class 8, 9 and 10, CBSE and State Board.'], ['Crash course', 'For Class 10 only, in February and March.']),
        part('steps', 'How to join', '', ['Tell us about your child', 'Fill in the form below. A teacher calls you back the same day.'], ['Come to a free demo class', 'Your child sits in with a real batch.'], ['Decide at home', 'Join when you are sure. If you need time to think, we call you after 3 days.']),
        part('prices', 'Fees', 'Monthly fees are due before the 5th. You can pay by UPI.', ['One subject', '₹2,500 a month'], ['Maths and Science', '₹4,500 a month'], ['Crash course, Class 10', '₹6,000 for the whole course']),
        form('Book a free demo class', 'Tell us who is coming, and we call you to agree a day.', students, ['Name', 'Parent Name', 'Phone', 'Child Class', 'Subject'], 'Book a demo'),
        form('Ask about the crash course', 'For Class 10 students who want to revise before the board exams.', crash, ['Name', 'Parent Name', 'Phone', 'Subject'], 'Ask about it'),
        part('questions', 'Questions parents ask', '', ['Is the demo class really free?', 'Yes. You pay only if your child joins.'], ['How big are the batches?', 'Never more than 12 students.'], ['Which boards do you teach?', 'CBSE and State Board.']),
        form('Invite us to your school', 'Our teachers also give weekend workshops at schools. We agree a date and a price with you first.', workshops, ['School Name', 'Principal Name', 'Phone', 'Email', 'Workshop Date'], 'Ask for a workshop'),
      ],
    },
    rules: [
      { list: 'Monthly Student', type: 'created' },
      { list: 'Monthly Student', type: 'quiet', stage: 'Follow Up', days: 3 },
      { list: 'School Workshop Lead', type: 'moved', stage: 'Signed' },
    ],
  }
}

function salon(): Template {
  const appointments = kind(
    'Appointment',
    'Appointments',
    { Name: 'text', Phone: 'phone', Service: ['Haircut', 'Hair colour', 'Facial', 'Waxing', 'Manicure and pedicure'], Date: 'date', Time: ['Morning', 'Afternoon', 'Evening'], Price: 'money', Stylist: 'person' },
    ['New Request', 'Confirmed', 'Visited', 'Rebook', 'No Show'],
    {
      'New Request': [
        ['Ritika Soni', '98291 63074', 'Hair colour', '+2', 'Afternoon'],
        ['Meher Bhandari', '98875 20418', 'Facial', '+3', 'Morning'],
      ],
      Confirmed: [
        ['Pallavi Rathore', '98280 97351', 'Haircut', '+0', 'Evening', '600'],
        ['Sana Qureshi', '98292 14586', 'Manicure and pedicure', '+1', 'Morning', '1100'],
        ['Garima Choudhary', '98871 35902', 'Hair colour', '+4', 'Afternoon', '2800'],
      ],
      Visited: [
        ['Nandini Mathur', '98283 78260', 'Facial', '-1', 'Evening', '1400'],
        ['Kavya Agarwal', '98295 41637', 'Haircut', '-2', 'Morning', '600'],
      ],
      Rebook: [
        ['Shalini Jain', '98878 06149', 'Hair colour', '-46', 'Afternoon', '2800'],
        ['Deepa Meena', '98286 52793', 'Waxing', '-33', 'Morning', '900'],
      ],
      'No Show': [['Aarti Saini', '98290 83415', 'Haircut', '-3', 'Evening', '600']],
    },
  )
  const bridal = kind(
    'Bridal Booking',
    'Bridal Bookings',
    { 'Bride Name': 'text', Phone: 'phone', 'Wedding Date': 'date', Venue: 'text', 'Make-up For': ['Wedding only', 'Wedding and reception', 'All functions'], 'Family Members': 'number', Quote: 'money', Artist: 'person' },
    ['New Enquiry', 'Trial Booked', 'Quote Sent', 'Advance Paid', 'Completed', 'Lost'],
    {
      'New Enquiry': [['Ishita Khandelwal', '98873 29160', '+68', 'Bani Park', 'All functions', '6']],
      'Trial Booked': [
        ['Priyanka Shekhawat', '98284 60357', '+41', 'Civil Lines', 'Wedding and reception', '3'],
        ['Hina Naqvi', '98298 71542', '+55', 'Vaishali Nagar', 'Wedding only', '2'],
      ],
      'Quote Sent': [
        ['Tanya Arora', '98870 48213', '+37', 'Mansarovar', 'All functions', '5', '58000'],
        ['Rashmi Goyal', '98281 95064', '+49', 'Malviya Nagar', 'Wedding and reception', '4', '36000'],
      ],
      'Advance Paid': [
        ['Divya Kanwar', '98293 17826', '+12', 'Amer Road', 'Wedding and reception', '4', '34000'],
        ['Simran Bedi', '98877 34095', '+26', 'Raja Park', 'Wedding only', '1', '18000'],
      ],
      Completed: [['Neha Vyas', '98285 80671', '-9', 'Sodala', 'All functions', '7', '62000']],
      Lost: [['Aditi Kothari', '98296 25348', '+20', 'Tonk Road', 'Wedding only', '2', '21000']],
    },
  )
  return {
    id: 'salon',
    name: 'Naya Look Salon',
    about: 'A salon with everyday appointments and bridal bookings, which take months and an advance.',
    draft: { name: 'Naya Look CRM', objects: [appointments, bridal] },
    site: {
      title: 'Naya Look Salon',
      colour: '#8E3B5E',
      style: 'classic',
      sections: [
        part('hero', 'Hair, skin and bridal make-up in Jaipur', 'Naya Look is a salon for women in C-Scheme, Jaipur. Book a time, and your chair is ready when you come.', ['Open', '10 am to 8 pm, closed on Tuesday'], ['Where', 'C-Scheme, Jaipur']),
        part('cards', 'What we do', '', ['Hair', 'Cuts, and colour for the whole head or only the roots.'], ['Skin', 'Facials and waxing.'], ['Hands and feet', 'Manicure and pedicure, together or on their own.'], ['Brides', 'Make-up, hair and draping for you and your family.']),
        part('prices', 'Prices', 'For long hair, colour can cost more. We tell you before we start.', ['Haircut', '₹600'], ['Hair colour', '₹2,800'], ['Facial', '₹1,400'], ['Waxing', '₹900'], ['Manicure and pedicure', '₹1,100'], ['Bridal make-up', '₹18,000 for the wedding day']),
        form('Book an appointment', 'Choose a day and we confirm the time by phone.', appointments, ['Name', 'Phone', 'Service', 'Date', 'Time'], 'Ask for a time'),
        part('steps', 'How a bridal booking works', '', ['Tell us the date', 'We check that an artist is free on that day.'], ['Come for a trial', 'You see your look before you decide.'], ['Get your quote', 'One price for all functions and everyone who needs make-up.'], ['Pay an advance', 'The day is yours once a part is paid.']),
        form('Ask about your wedding', 'Tell us when and where, and how many of your family need make-up too.', bridal, ['Bride Name', 'Phone', 'Wedding Date', 'Venue', 'Make-up For', 'Family Members'], 'Check my date'),
        part('questions', 'Good to know', '', ['Can I come without an appointment?', 'Yes, but you may have to wait. People who booked go first.'], ['Do you come to the venue?', 'Yes, for brides. Other services are at the salon.']),
      ],
    },
    rules: [
      { list: 'Appointment', type: 'created' },
      { list: 'Appointment', type: 'moved', stage: 'Rebook' },
      { list: 'Bridal Booking', type: 'quiet', stage: 'Quote Sent', days: 2 },
    ],
  }
}

function gym(): Template {
  const times = ['5 to 7 am', '7 to 10 am', '5 to 7 pm', '7 to 10 pm']
  const trials = kind(
    'Free Trial',
    'Free Trials',
    { Name: 'text', Phone: 'phone', Goal: ['Lose weight', 'Get stronger', 'Stay fit', 'Back to sport'], 'Preferred Time': times, 'Trial Date': 'date', 'Trained Before': 'checkbox', Trainer: 'person' },
    ['New Lead', 'Trial Booked', 'Trial Done', 'Thinking', 'Joined', 'Lost'],
    {
      'New Lead': [
        ['Akash Wankhede', '98231 70426', 'Get stronger', '7 to 10 pm'],
        ['Shruti Dhole', '98904 58139', 'Lose weight', '7 to 10 am'],
      ],
      'Trial Booked': [
        ['Farhan Sheikh', '98608 13957', 'Stay fit', '5 to 7 am', '+1', 'false'],
        ['Mrunal Kale', '98229 46081', 'Lose weight', '5 to 7 pm', '+2', 'false'],
      ],
      'Trial Done': [['Sandeep Rathod', '98506 92374', 'Get stronger', '7 to 10 pm', '-1', 'true']],
      Thinking: [
        ['Rakesh Bante', '98237 05618', 'Lose weight', '5 to 7 pm', '-5', 'false'],
        ['Komal Ingle', '98909 31742', 'Stay fit', '7 to 10 am', '-7', 'true'],
      ],
      Joined: [
        ['Aniket Meshram', '98604 87205', 'Get stronger', '5 to 7 am', '-12', 'true'],
        ['Pranali Zade', '98226 19573', 'Back to sport', '7 to 10 am', '-16', 'true'],
      ],
      Lost: [['Vishal Tembhurne', '98503 64890', 'Stay fit', '7 to 10 pm', '-18', 'false']],
    },
  )
  const members = kind(
    'Member',
    'Members',
    { Name: 'text', Phone: 'phone', Plan: ['1 month', '3 months', '12 months'], 'Renewal Date': 'date', Fee: 'money', 'Personal Training': 'checkbox', Trainer: 'person' },
    ['Active', 'Paused', 'Renewal Due', 'Renewed', 'Left'],
    {
      Active: [
        ['Aniket Meshram', '98604 87205', '3 months', '+78', '3600', 'false'],
        ['Pranali Zade', '98226 19573', '12 months', '+349', '12000', 'true'],
        ['Tushar Nagpure', '98238 40961', '1 month', '+16', '1400', 'false'],
        ['Swati Lonare', '98902 75318', '3 months', '+43', '3600', 'true'],
      ],
      Paused: [['Gaurav Dubey', '98601 28654', '12 months', '+120', '12000', 'false']],
      'Renewal Due': [
        ['Nilesh Katole', '98224 93107', '1 month', '+3', '1400', 'false'],
        ['Ayesha Pathan', '98505 16982', '3 months', '-2', '3600', 'false'],
      ],
      Renewed: [['Harsh Gupta', '98235 67240', '12 months', '+361', '12000', 'false']],
      Left: [['Rohan Pillai', '98908 04573', '1 month', '-38', '1400', 'false']],
    },
  )
  return {
    id: 'gym',
    name: 'Loha Gym',
    about: 'A gym that starts everyone with a free trial, and has to remember who is about to renew.',
    draft: { name: 'Loha Gym CRM', objects: [trials, members] },
    site: {
      title: 'Loha Gym',
      colour: '#F2B705',
      style: 'bold',
      sections: [
        part('hero', 'Lift heavy. Start light.', 'Loha Gym is in Dharampeth, Nagpur. Your first 3 days are free, with a trainer next to you.', ['Morning', '5 am to 10 am'], ['Evening', '5 pm to 10 pm'], ['Closed', 'Sunday']),
        part('cards', 'What is on the floor', '', ['Free weights', 'Racks, benches and dumbbells up to 40 kg.'], ['Machines', 'One for every big muscle, and a trainer who sets it to your height.'], ['Cardio', 'Treadmills, cycles and a rowing machine.'], ['Ladies’ batch', '7 am to 10 am, with a woman as your trainer.']),
        part('steps', 'Your first 3 days', '', ['Learn the moves', 'A trainer shows you how to squat, push and pull, with light weights.'], ['Find your level', 'You try the machines and we write down what suits you.'], ['Get your plan', 'You leave with a plan for the first month, also if you don’t join.']),
        form('Try it for free', 'Choose a time that suits you. We call to fix the day.', trials, ['Name', 'Phone', 'Goal', 'Preferred Time', 'Trained Before'], 'Book my free trial'),
        part('prices', 'Membership', 'Everyone can use the whole gym.', ['1 month', '₹1,400'], ['3 months', '₹3,600'], ['12 months', '₹12,000'], ['Personal training', '₹4,500 a month, on top of your plan']),
        part('questions', 'Before you come', '', ['What do I bring?', 'Clean shoes, a towel and water.'], ['I have never trained. Is that fine?', 'Yes. The free trial is made for you.'], ['Can I pause?', 'Yes, with the 12 months plan, once a year for a month.']),
      ],
    },
    rules: [
      { list: 'Free Trial', type: 'created' },
      { list: 'Free Trial', type: 'quiet', stage: 'Thinking', days: 2 },
      { list: 'Member', type: 'moved', stage: 'Renewal Due' },
    ],
  }
}

function clinic(): Template {
  const patients = kind(
    'Patient',
    'Patients',
    { Name: 'text', Phone: 'phone', Problem: ['Back or neck pain', 'Knee pain', 'Shoulder pain', 'Sports injury', 'After an operation'], 'Visit Date': 'date', 'Preferred Time': ['Morning', 'Evening'], 'Home Visit': 'checkbox', Fee: 'money', Therapist: 'person' },
    ['New Enquiry', 'Visit Booked', 'Visited', 'Follow Up', 'Closed', 'No Show'],
    {
      'New Enquiry': [
        ['Alok Srivastava', '98391 26047', 'Back or neck pain', '', 'Evening', 'false'],
        ['Shabana Rizvi', '98380 71953', 'After an operation', '', 'Morning', 'true'],
      ],
      'Visit Booked': [
        ['Pradeep Tiwari', '98394 50286', 'Knee pain', '+0', 'Evening', 'false', '700'],
        ['Manju Awasthi', '98387 18634', 'Shoulder pain', '+1', 'Morning', 'false', '700'],
        ['Ravi Nigam', '98396 93471', 'After an operation', '+2', 'Morning', 'true', '1000'],
      ],
      Visited: [['Seema Bajpai', '98382 47190', 'Back or neck pain', '-1', 'Morning', 'false', '700']],
      'Follow Up': [
        ['Aman Verma', '98398 05362', 'Sports injury', '-6', 'Evening', 'false', '500'],
        ['Kusum Mishra', '98385 62917', 'Knee pain', '-9', 'Morning', 'true', '1000'],
      ],
      Closed: [['Danish Ali', '98393 84025', 'Sports injury', '-34', 'Evening', 'false', '500']],
      'No Show': [['Vineet Saxena', '98389 31708', 'Back or neck pain', '-3', 'Evening', 'false', '700']],
    },
  )
  return {
    id: 'clinic',
    name: 'Sahaj Clinic',
    about: 'A physiotherapy clinic that books visits, also at home, and calls patients back.',
    draft: { name: 'Sahaj Clinic CRM', objects: [patients] },
    site: {
      title: 'Sahaj Clinic',
      colour: '#0F7F7A',
      style: 'calm',
      sections: [
        part('hero', 'Physiotherapy in Gomti Nagar, Lucknow', 'Sahaj Clinic helps with pain in the back, neck, knees and shoulders, and with getting strong again after an operation.', ['Morning', '9 am to 1 pm'], ['Evening', '5 pm to 8 pm'], ['Closed', 'Sunday']),
        part('cards', 'What we treat', '', ['Back and neck pain', 'Often from long hours at a desk or on a scooter.'], ['Knee and shoulder pain', 'Exercises that fit what you can do today.'], ['Sports injuries', 'From the first week until you play again.'], ['After an operation', 'We follow what your surgeon wrote. Bring the papers.']),
        part('steps', 'Your first visit', 'It takes about 45 minutes.', ['We listen', 'You tell us where it hurts, and since when.'], ['We check how you move', 'Wear something loose.'], ['You start', 'You do your first exercises here, and get a short list for home.']),
        part('prices', 'Fees', 'You pay after each visit. There are no packages to buy.', ['First visit', '₹700'], ['Next visits', '₹500'], ['Visit at your home', '₹1,000, in Gomti Nagar and Indira Nagar']),
        form('Book a visit', 'We call you to agree a time.', patients, ['Name', 'Phone', 'Problem', 'Visit Date', 'Preferred Time', 'Home Visit'], 'Book a visit'),
        part('questions', 'Questions patients ask', '', ['Do I need a letter from a doctor?', 'No. If you have reports or X-rays, please bring them.'], ['How many visits will I need?', 'We can tell you after the first one.'], ['Can you come to my mother at home?', 'Yes, in Gomti Nagar and Indira Nagar.']),
        part('text', 'In an emergency', 'We are not a hospital. After a bad fall or an accident, or with chest pain, call 112 first.'),
      ],
    },
    rules: [
      { list: 'Patient', type: 'created' },
      { list: 'Patient', type: 'quiet', stage: 'Follow Up', days: 3 },
      { list: 'Patient', type: 'moved', stage: 'No Show' },
    ],
  }
}

function bakery(): Template {
  const cakes = kind(
    'Cake Order',
    'Cake Orders',
    { Name: 'text', Phone: 'phone', Occasion: ['Birthday', 'Anniversary', 'Wedding', 'Something else'], Flavour: ['Chocolate', 'Mango', 'Nolen gur', 'Vanilla and fruit'], Size: ['Half kg', '1 kg', '2 kg', '3 kg'], 'Delivery Date': 'date', Price: 'money', Baker: 'person' },
    ['New Order', 'Design Agreed', 'Advance Paid', 'Baking', 'Ready', 'Delivered', 'Cancelled'],
    {
      'New Order': [
        ['Moumita Ghosh', '98300 47162', 'Birthday', 'Chocolate', '1 kg', '+5'],
        ['Rahul Agarwal', '98312 90538', 'Anniversary', 'Vanilla and fruit', '2 kg', '+8'],
      ],
      'Design Agreed': [
        ['Sharmila Dutta', '98305 28471', 'Birthday', 'Nolen gur', '1 kg', '+4', '1100'],
        ['Joseph Gomes', '98317 63095', 'Wedding', 'Vanilla and fruit', '3 kg', '+15', '3600'],
      ],
      'Advance Paid': [['Paromita Sen', '98303 15784', 'Birthday', 'Mango', '2 kg', '+2', '2000']],
      Baking: [
        ['Arjun Banerjee', '98319 74206', 'Birthday', 'Chocolate', '1 kg', '+1', '1000'],
        ['Nusrat Jahan', '98308 52913', 'Anniversary', 'Nolen gur', 'Half kg', '+1', '600'],
      ],
      Ready: [['Subhash Roy', '98314 09687', 'Birthday', 'Vanilla and fruit', '1 kg', '+0', '900']],
      Delivered: [['Tania Mondal', '98306 81342', 'Birthday', 'Chocolate', '2 kg', '-2', '1900']],
      Cancelled: [['Amit Shaw', '98311 36950', 'Something else', 'Mango', 'Half kg', '-4', '550']],
    },
  )
  const bulk = kind(
    'Bulk Order',
    'Bulk Orders',
    { 'Company Name': 'text', 'Contact Name': 'text', Phone: 'phone', 'What They Need': 'text', Boxes: 'number', 'Delivery Date': 'date', Quote: 'money', 'Looked After By': 'person' },
    ['New Enquiry', 'Tasting', 'Quote Sent', 'Confirmed', 'Delivered', 'Lost'],
    {
      'New Enquiry': [['Hooghly Paper Works', 'Debjani Pal', '98307 24819', 'Sweet boxes for the staff', '120', '+21']],
      Tasting: [['Sunbeam Play School', 'Rina D’Souza', '98315 60243', 'Cupcakes for the annual day', '85', '+13']],
      'Quote Sent': [
        ['Tidewater Logistics', 'Ashok Nandi', '98302 97516', 'Dry cake and cookies', '200', '+18', '44000'],
        ['Lakeview Housing Society', 'Mita Basu', '98318 43720', 'Sweet boxes for every flat', '64', '+10', '16000'],
      ],
      Confirmed: [['Banyan Tree Books', 'Imtiaz Haque', '98304 71958', 'Brownies for a book launch', '40', '+3', '7200']],
      Delivered: [['Eastern Dental Supplies', 'Kaushik Saha', '98316 08374', 'Fruit cake boxes', '90', '-11', '19800']],
      Lost: [['Metro Fit Studio', 'Payel Kundu', '98309 52461', 'Sugar-free cookies', '50', '-6', '9000']],
    },
  )
  return {
    id: 'bakery',
    name: 'Meetha Bakery',
    about: 'A bakery that makes cakes to order, and boxes for offices and schools.',
    draft: { name: 'Meetha Bakery CRM', objects: [cakes, bulk] },
    site: {
      title: 'Meetha Bakery',
      colour: '#9C4A1A',
      style: 'classic',
      sections: [
        part('hero', 'Cakes with the taste of Kolkata', 'Meetha Bakery is in Gariahat. We bake every cake to order, and none of them has egg in it.', ['Open', '8 am to 9 pm, every day'], ['Baking since', '2011']),
        part('cards', 'Flavours', '', ['Nolen gur', 'Date palm jaggery and soft cream.'], ['Chocolate', 'Dark and not too sweet. The one children ask for.'], ['Mango', 'With real mango pulp.'], ['Vanilla and fruit', 'Light, with whatever fruit is good that week.']),
        part('prices', 'Prices for 1 kg', 'A cake of 1 kg is enough for about 10 people. Flowers and figures cost extra.', ['Nolen gur', '₹1,100'], ['Chocolate', '₹1,000'], ['Mango', '₹1,000'], ['Vanilla and fruit', '₹900']),
        form('Order a cake', 'Please order at least 2 days before. We call you to talk about the design.', cakes, ['Name', 'Phone', 'Occasion', 'Flavour', 'Size', 'Delivery Date'], 'Send my order'),
        part('steps', 'What happens next', '', ['We agree on the design', 'Send us a picture, or let us surprise you.'], ['You pay half', 'Then your day is booked in our oven.'], ['We bring it', 'Free in Gariahat and Ballygunge. You can also pick it up.']),
        part('text', 'For offices, schools and housing societies', 'We pack sweets, cookies and dry cake in boxes, from 40 boxes. You taste first and decide after.'),
        form('Ask for boxes', 'Tell us what you have in mind and how many you need.', bulk, ['Company Name', 'Contact Name', 'Phone', 'What They Need', 'Boxes', 'Delivery Date'], 'Ask for a tasting'),
        part('questions', 'Good to know', '', ['Are your cakes eggless?', 'Yes, all of them.'], ['Can I change my order?', 'Yes, until the day before we bake.'], ['Do you write a name on the cake?', 'Yes, that is free. Tell us how to spell it.']),
      ],
    },
    rules: [
      { list: 'Cake Order', type: 'created' },
      { list: 'Cake Order', type: 'moved', stage: 'Baking' },
      { list: 'Bulk Order', type: 'quiet', stage: 'Quote Sent', days: 4 },
    ],
  }
}

function repairs(): Template {
  const jobs = kind(
    'Repair Job',
    'Repair Jobs',
    { Name: 'text', Phone: 'phone', Machine: ['Washing machine', 'Fridge', 'AC', 'Microwave', 'Water purifier'], Problem: 'text', Area: 'text', 'Visit Date': 'date', Quote: 'money', Technician: 'person' },
    ['New Call', 'Visit Booked', 'Quote Given', 'Approved', 'Repairing', 'Ready', 'Paid', 'Not Repairable'],
    {
      'New Call': [
        ['Sowmya Hegde', '98450 31927', 'Washing machine', 'Does not spin', 'Jayanagar'],
        ['Mohammed Irfan', '98861 74053', 'Fridge', 'Water on the floor', 'BTM Layout'],
      ],
      'Visit Booked': [
        ['Latha Murthy', '98453 60284', 'Water purifier', 'No water comes out', 'JP Nagar', '+0'],
        ['Abhishek Nair', '98867 19540', 'Microwave', 'Runs but does not heat', 'Koramangala', '+1'],
      ],
      'Quote Given': [['Girish Kulkarni', '98456 82793', 'AC', 'Cools only a little', 'Banashankari', '-2', '3400']],
      Approved: [['Preethi Shetty', '98869 05316', 'Washing machine', 'Loud noise when it spins', 'Jayanagar', '-3', '2650']],
      Repairing: [['Naveen Gowda', '98452 47068', 'Fridge', 'Freezer is not cold', 'Basavanagudi', '-4', '4200']],
      Ready: [['Anjali Menon', '98864 93715', 'Microwave', 'Door does not close', 'HSR Layout', '-5', '950']],
      Paid: [['Suresh Babu', '98459 26401', 'AC', 'Drips water inside', 'JP Nagar', '-8', '1200']],
      'Not Repairable': [['Kiran Rao', '98862 58179', 'Water purifier', 'Cracked tank', 'BTM Layout', '-7']],
    },
  )
  const contracts = kind(
    'Yearly Contract',
    'Yearly Contracts',
    { 'Business Name': 'text', 'Contact Name': 'text', Phone: 'phone', 'Number of Machines': 'number', 'Visit Date': 'date', 'Yearly Price': 'money', Technician: 'person' },
    ['New Enquiry', 'Site Visit', 'Offer Sent', 'Signed', 'Renewal Due', 'Lost'],
    {
      'New Enquiry': [['Cubbon Coworking', 'Deepika Rai', '98454 70536', '9']],
      'Site Visit': [['Namma Tiffin Room', 'Raghav Bhat', '98868 12694', '5', '+2']],
      'Offer Sent': [
        ['Silver Oak PG', 'Mary Fernandes', '98457 39812', '14', '-5', '21000'],
        ['Lalbagh Guest House', 'Srinivas Iyengar', '98865 04278', '11', '-7', '16500'],
      ],
      Signed: [['Little Steps Day Care', 'Asma Begum', '98451 86047', '6', '-30', '9000']],
      'Renewal Due': [['Hotel Tungabhadra', 'Vinod Shenoy', '98860 41395', '22', '-352', '33000']],
      Lost: [['Pixel Design Studio', 'Rohini Das', '98458 67120', '4', '-20', '6000']],
    },
  )
  return {
    id: 'repairs',
    name: 'Theek Karo Repairs',
    about: 'A home appliance repair shop with visits, quotes and yearly contracts for small businesses.',
    draft: { name: 'Theek Karo CRM', objects: [jobs, contracts] },
    site: {
      title: 'Theek Karo Repairs',
      colour: '#D6361F',
      style: 'bold',
      sections: [
        part('hero', 'It is broken. We come and fix it.', 'Theek Karo repairs washing machines, fridges, ACs, microwaves and water purifiers in South Bengaluru.', ['Visit', '₹250, and free if we repair it'], ['Open', '9 am to 7 pm, Monday to Saturday']),
        part('steps', 'How it goes', '', ['Tell us what is wrong', 'Use the form. We call you the same day.'], ['We come and look', 'The technician tells you what broke, and what it costs to fix.'], ['You decide', 'We start only after you say yes.'], ['It works again', 'You try it yourself before you pay.']),
        part('prices', 'Common repairs', 'With the parts. Your price can be different, and you know it before we start.', ['AC service', '₹1,200'], ['Washing machine drum', '₹2,650'], ['Fridge compressor', '₹4,200'], ['Microwave door', '₹950']),
        form('Book a repair', 'Write what the machine does, or does not do.', jobs, ['Name', 'Phone', 'Machine', 'Problem', 'Area'], 'Send a technician'),
        part('cards', 'Where we go', '', ['Jayanagar and JP Nagar', 'Also Banashankari and Basavanagudi.'], ['BTM Layout', 'Also Koramangala and HSR Layout.']),
        part('text', 'For hostels, offices and small hotels', 'With a yearly contract we check every machine 2 times a year, and come first to you when something breaks. You pay ₹1,500 a year for each machine.'),
        form('Ask about a contract', 'We come to count and check the machines, and then send you an offer.', contracts, ['Business Name', 'Contact Name', 'Phone', 'Number of Machines', 'Visit Date'], 'Ask for an offer'),
        part('questions', 'Before you call', '', ['What if it can’t be repaired?', 'Then you pay only for the visit.'], ['Do you take the machine with you?', 'Mostly not. If we must, we bring it back ourselves.'], ['Do you sell machines?', 'No. We only repair them.']),
      ],
    },
    rules: [
      { list: 'Repair Job', type: 'created' },
      { list: 'Repair Job', type: 'moved', stage: 'Approved' },
      { list: 'Yearly Contract', type: 'quiet', stage: 'Offer Sent', days: 3 },
    ],
  }
}

export const templates: Template[] = [coaching(), salon(), gym(), clinic(), bakery(), repairs()]
