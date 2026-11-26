// All invitation copy and media in one place. Edit this file to personalise the invite.

const a = (file: string) => `/assets/${file}`;

export const assets = {
  /** Opening screen pieces, derived by cover/build_cover.py from the original art in cover/original/. */
  cover: {
    velvet: a("cover-velvet.webp"),
    corner: a("cover-corner.png"),
    envelope: a("envelope-royal.webp"),
    /** The same envelope cut into the layers its opening animation moves; all share its 881x907 canvas. */
    layers: {
      back: a("envelope/back.webp"),
      pocket: a("envelope/pocket.webp"),
      flap: a("envelope/flap.webp"),
      flapBack: a("envelope/flap-back.webp"),
      seal: a("envelope/seal.webp"),
    },
  },
  revealBg: a("reveal-bg.webp"),
  /** The couple cut out of their portrait for the closing section (finale/build_finale.py). */
  finale: { couple: a("finale/couple.webp") },
  /**
   * The opening screen, from crest/decor/build_decor.py: the crest without its four corner bouquets, its paint
   * lifted off its paper so it lands on the page's own, and the Ganesh blessing in the crest's forest green.
   */
  decor: {
    /** crest-core with its paint firmed up and colours enriched for the blue sky (crest/decor/build_crest_sky.py) */
    crest: a("decor/crest-sky.webp"),
    ganesh: a("decor/ganesh.webp"),
  },
  /**
   * The venue painting behind the crest (venue/build_venue.py): the whole painting at two widths, and a crop
   * centred on the mandap for phones. Its sky reaches the mandap's canopy at 46.5% of its height.
   */
  venue: {
    wide: [a("venue/mandap-wide-1600.webp"), a("venue/mandap-wide-2400.webp")] as const,
    phone: a("venue/mandap-phone-800.webp"),
  },
  /** The royal elephant from the previous crest, on its own (crest/build_crest.py), flanking the date reveal. */
  elephant: a("elephant.webp"),
  song: a("wedding-song.mp3"),
  /** Full-screen portrait after the invitation; `focus` keeps faces in frame on narrow phones. */
  hero: { src: a("album/couple-02.jpg"), focus: "55% 25%" },
};

/** Music starts at this offset (seconds) and fades to this volume. */
export const music = { startAt: 15, volume: 0.7 };

/** Countdown target. */
export const weddingDate = new Date("2027-02-16T00:00:00+05:30");

export const couple = { groom: "Koshal", bride: "Krishna" };
export const coupleNames = `${couple.groom} & ${couple.bride}`;
export const hashtag = "#ItsKrishalKnot";
export const srTitle = `You are Invited — ${coupleNames}`;

/**
 * The three plaques the "Reveal the Date" ceremony uncovers. Each spins like a reel through its `spin` values
 * before landing on `value`.
 */
export const dateReveal = [
  { label: "Dates", value: "14–16", spin: ["03–05", "21–23", "08–10", "27–29", "11–13", "05–07"] },
  { label: "Month", value: "Feb", spin: ["Oct", "Dec", "Jan", "Nov", "Mar", "Apr"] },
  { label: "Year", value: "2027", spin: ["2025", "2028", "2026", "2029", "2024", "2026"] },
];

export type Side = "ladke" | "ladki";

export interface Parentage {
  relation: string;
  first: string;
  second: string;
}

export interface Person {
  name: string;
  parentage: Parentage[];
}

/** A group on the family page; wrap a family phrase in *asterisks* to set it in the script face. */
export interface RegardsGroup {
  title: string;
  lines: string[];
}

/** A family member guests can call to RSVP; `phone` is the 10-digit Indian mobile number. */
export interface RsvpContact {
  name: string;
  phone: string;
}

export interface SideContent {
  label: string;
  blessing: string;
  invite: string;
  first: Person;
  second: Person;
  /** "large": one name per line, bigger type. "compact": small stacked lines. */
  regardsVariant: "large" | "compact";
  regards: RegardsGroup[];
  /** This family's tap-to-call RSVP contacts; the closing page shows both families' lists side by side. */
  rsvp: RsvpContact[];
}

const groomParents: Parentage = {
  relation: "S/O",
  first: "Smt. Sunita Devi Baldewa",
  second: "Shri Kanhaiyalal ji Baldewa",
};
const brideParents: Parentage = {
  relation: "D/o",
  first: "Smt. Sweta Bagri",
  second: "Surendra Kumar Bagri",
};

export const sides: Record<Side, SideContent> = {
  ladke: {
    label: "Ladkewaale",
    blessing: "With the blessings of Late Smt. Mukhi Devi Baldewa & Late Shri Hukumchand ji Baldewa",
    invite: "We cordially invite you to the wedding ceremony of their Grandson",
    first: { name: "Koshal", parentage: [groomParents] },
    second: {
      name: "Krishna",
      parentage: [
        {
          relation: "GD/o",
          first: "Smt. Premlata Bagri",
          second: "Late Shri Onkar Mal ji Bagri",
        },
        brideParents,
      ],
    },
    regardsVariant: "large",
    regards: [
      {
        title: "Welcome By",
        lines: ["Inderchand Baldewa", "Jayprakash Baldewa - Manju Baldewa", "Mohanlal Baldewa - Usha Baldewa"],
      },
      {
        title: "Special Welcome By",
        lines: ["Gaurav, Sayong, Yunay, Advik"],
      },
      {
        title: "Maternal Side",
        lines: [
          "Late Laxminarayan ji Binani (Nana) & Kamla Devi Binani",
          "Pradeep Binani",
          "Sushil Binani",
          "Vinod Binani",
        ],
      },
    ],
    rsvp: [
      { name: "Jayprakash Baldewa", phone: "9436003647" },
      { name: "Kanhaiyalal Baldewa", phone: "9324155566" },
      { name: "Bhagirath Baldewa", phone: "9960722884" },
      { name: "Piyush Rathi", phone: "9967790563" },
    ],
  },
  ladki: {
    label: "Ladkiwaale",
    blessing: "Smt. Premlata Bagri & Late Shri Onkar Mal ji Bagri",
    invite: "Cordially invite you to the wedding celebrations of their grand daughter",
    first: { name: "Krishna", parentage: [brideParents] },
    second: {
      name: "Koshal",
      parentage: [
        {
          relation: "GS/o",
          first: "Late Smt. Mukhi Devi Baldewa",
          second: "Late Shri Hukumchand ji Baldewa",
        },
        groomParents,
      ],
    },
    regardsVariant: "compact",
    regards: [
      {
        title: "Welcome By",
        lines: [
          "Mahendra Kumar Bagri - Uma Bagri",
          "Surendra Kumar Bagri - Sweta Bagri",
          "Bhawani & Darshan (Brother)",
          "*Bagri and Family*",
        ],
      },
      {
        title: "Special Request",
        lines: [
          "Hari ji Dudhani - Saroj Dudhani",
          "Sanjay ji Kalani - Kalpana Kalani",
          "Sachin ji Bihani - Monalisa Bihani",
          "Sunny ji Sharma - Pridhi Sharma",
          "*Krishna Maasi ke Dil ke Tukde* - Savi & Jaivik",
        ],
      },
      {
        title: "Maternal Side",
        lines: [
          "Late Smt. Kaushalya Devi Daga & Late Shri Deepchand ji Daga",
          "Smt. Neena Daga & Mahendra kumar ji Daga",
          "Nikunj Daga (Nephew)",
          "*Daga and Family*",
          "Sardarshar",
        ],
      },
    ],
    rsvp: [
      { name: "Mahendra Bagri", phone: "9811195171" },
      { name: "Surendra Bagri", phone: "9953043025" },
      { name: "Gopal Lakhotia", phone: "9082403198" },
      { name: "Bhawani Bagri", phone: "9999291681" },
      { name: "Darshan Bagri", phone: "9811703171" },
    ],
  },
};

export interface WeddingEvent {
  id: string;
  title: string;
  subtitle?: string;
  /** Start time on the day, 24-hour "HH:MM" in Indian Standard Time; shown as "2:00 PM". */
  start: string;
  /** Omit until the venue is confirmed; the programme then hides the location line. */
  venue?: string;
}

/** Calendar entries last this long when added to a guest's calendar (the programme only gives a start time). */
export const eventHours = 3;

/** `date` is "YYYY-MM-DD" (shown as "14th February 2027"). */
export const eventDays: { id: string; date: string; events: WeddingEvent[] }[] = [
  {
    id: "day-1",
    date: "2027-02-14",
    events: [
      { id: "birad", title: "Birad", start: "14:00" },
      { id: "bhajan", title: "Bhajan Jamming", start: "18:30" },
    ],
  },
  {
    id: "day-2",
    date: "2027-02-15",
    events: [
      { id: "maayra", title: "Maayra", subtitle: "Groom side & Bride side", start: "10:00" },
      { id: "sangeet", title: "Sangeet", start: "18:30" },
    ],
  },
  {
    id: "day-3",
    date: "2027-02-16",
    events: [
      { id: "carnival", title: "Rajasthani Carnival", start: "10:00" },
      { id: "baarat", title: "Baarat", start: "17:00" },
      { id: "dhukav", title: "Dhukav", subtitle: "Bride side", start: "19:00" },
      { id: "reception", title: "Reception", start: "20:00" },
      { id: "phere", title: "Phere", start: "22:00" },
    ],
  },
];

export interface WardrobeLook {
  key: string;
  date: string;
  name: string;
  /** Small caps line under the title, e.g. the event's other name. */
  subtitle?: string;
  attire: string;
  women: string;
  men: string;
  /** Finished 9:16 poster (title, attire frame and guests all in the image). */
  poster: string;
}

export const wardrobe: WardrobeLook[] = [
  {
    key: "birad",
    date: "14 February, 2027",
    name: "Birad",
    attire: "Sari & Kurta",
    women: "Elegant Sarees",
    men: "Kurta Pyjama & Kurta Sets",
    poster: a("wardrobe/birad.jpg"),
  },
  {
    key: "bhajan",
    date: "14 February, 2027",
    name: "Bhajan Jamming",
    attire: "Shades of Orange",
    women: "Sarees, Suits & Anarkalis in saffron and orange",
    men: "Kurta Sets & Nehru Jackets in orange tones",
    poster: a("wardrobe/bhajan.jpg"),
  },
  {
    key: "maayra",
    date: "15 February, 2027",
    name: "Maayra",
    subtitle: "Groom side & Bride side",
    attire: "Shades of Pink",
    women: "Sarees, Lehengas & Suits in pink",
    men: "Kurtas with jackets in pink shades",
    poster: a("wardrobe/maayra.jpg"),
  },
  {
    key: "sangeet",
    date: "15 February, 2027",
    name: "Sangeet",
    attire: "Glitz & Glam",
    women: "Sequin Sarees, Shimmer Lehengas & Gowns",
    men: "Embellished Kurtas, Indo-westerns & Tuxedos",
    poster: a("wardrobe/sangeet.jpg"),
  },
  {
    key: "carnival",
    date: "16 February, 2027",
    name: "Rajasthani Carnival",
    attire: "Rajputi",
    women: "Rajputi Poshak",
    men: "Angrakha or Kurta with Safa",
    poster: a("wardrobe/carnival.jpg"),
  },
  {
    key: "wedding",
    date: "16 February, 2027",
    name: "Wedding",
    subtitle: "Baarat · Reception · Phere",
    attire: "Royal Indian · Nawabi",
    women: "Heavy Lehengas, Sarees & Shararas",
    men: "Sherwanis, Achkans & Bandhgalas",
    poster: a("wardrobe/wedding.jpg"),
  },
];

/**
 * The album (photos from bride&groom/, resized into public/assets/album/), shown as the hanging-frame "Our Story".
 * - `focus`: CSS object-position that keeps faces in view in the frame.
 * - `caption`: the photo's story line (PhotoStory.tsx, on hold: not shown while the client decides on the lines);
 *   wrap a word in *asterisks* for the gold italic face.
 * - `tag`: written on the frame's mat.
 */
export interface AlbumPhoto {
  src: string;
  focus: string;
  caption: string[];
  tag: string;
}
export const album: AlbumPhoto[] = [
  { src: a("album/couple-14.jpg"), focus: "50% 30%", caption: ["It’s started here"], tag: "It’s started here" },
  { src: a("album/couple-04.jpg"), focus: "45% 25%", caption: ["We said yes"], tag: "We said yes" },
  { src: a("album/couple-15.jpg"), focus: "45% 30%", caption: ["Blessed"], tag: "Blessed" },
  { src: a("album/couple-12.jpg"), focus: "50% 30%", caption: ["Hand in hand"], tag: "Hand in hand" },
  { src: a("album/couple-13.jpg"), focus: "10% 30%", caption: ["Lost in each other"], tag: "Lost in each other" },
  { src: a("album/couple-03.jpg"), focus: "55% 30%", caption: ["Adventure"], tag: "Adventure" },
  { src: a("album/couple-11.jpg"), focus: "45% 30%", caption: ["Endless laughter"], tag: "Endless laughter" },
  { src: a("album/couple-01.jpg"), focus: "45% 30%", caption: ["Forever together"], tag: "Forever together" },
];

/** Typical mid-February weather in Rajasthan (seasonal averages, not a forecast). */
export const weather = {
  title: "Rajasthan Weather",
  blurb: "Mid-February brings sunny days, pleasant afternoons and cool evenings.",
  days: [
    { key: "d1", date: "14 Feb", sky: "sun", high: "26°", low: "11°", note: "Sunny & pleasant" },
    { key: "d2", date: "15 Feb", sky: "sun-cloud", high: "27°", low: "12°", note: "Clear skies" },
    { key: "d3", date: "16 Feb", sky: "cloud", high: "27°", low: "12°", note: "Cool evenings" },
  ],
};

export interface Venue {
  key: string;
  image: string;
  alt: string;
  label: string;
  name: string;
  mapUrl: string;
}

/** Empty until venues are confirmed; the Venues section and its nav tab stay hidden while empty. */
export const venues: Venue[] = [];

/** Footer credits; the footer is hidden while empty. */
export const credits: { label: string; value: string }[] = [];

/**
 * The guest RSVP (Rsvp.tsx, saved to the family's Google Sheet: docs/RSVP-SETUP.md). One question per step:
 * slide to say yes (or "Can't make it" / "Tentative"), name and mobile, anyone coming along, then the guest's
 * own page with their answer and the details the families need to plan their stay.
 */
export const rsvpCopy = {
  eyebrow: "Kindly respond",
  question: "Will you join us?",
  invite: `We've saved a seat for you — let ${couple.groom} & ${couple.bride} know you're coming.`,
  slide: "Slide to say yes",
  slideLabel: "Confirm you are attending",
  decline: "Can't make it",
  tentative: "Tentative",
  status: { attending: "Attending", tentative: "Tentative", declined: "Can't make it" },
  who: {
    eyebrow: "You're invited to",
    question: "Tell us who you are",
    name: "Your name",
    phone: "Mobile number",
    phoneHint: "So the families can reach you about your stay. Only they can see it.",
    next: "Continue",
  },
  saving: "Saving your RSVP…",
  companions: {
    question: "Anyone coming with you?",
    body: "Add kids, grandparents or anyone else travelling with you, so the families can plan for them. Only you and the family can see them.",
    add: "Add someone",
    name: "Their name",
    relation: "Relation",
    relations: ["Spouse", "Son", "Daughter", "Mother", "Father", "Grandparent", "Sibling", "Friend"],
    skip: "No one else, continue",
    save: "Continue",
  },
  hub: {
    back: `${couple.groom} & ${couple.bride}'s invitation`,
    yourRsvp: "Your RSVP",
    change: "Change",
    before: "Before the wedding",
    beforeBody: "Help the families plan your stay — it takes a minute.",
    declined: "We'll miss you — thank you for letting us know. If your plans change, tap Change above.",
    travel: { title: "Travel details", empty: "How and when you're arriving and leaving", add: "Add", edit: "Edit" },
    people: { title: "Family coming with you", empty: "Kids, grandparents or anyone travelling with you", add: "Add", edit: "Edit" },
    room: { title: "Room number", empty: "Not assigned yet — it'll appear here", assigned: "Your room", view: "Refresh" },
    info: { title: "Wedding information", body: "The programme, dress codes and the families' contacts", view: "View" },
  },
  change: { question: "Will you join us?", hint: "Tap your answer — it's saved straight away." },
  travel: {
    question: "Your travel details",
    body: "So the families can arrange your pickup and stay.",
    mode: "Travelling by",
    modes: { flight: "Flight", train: "Train", car: "Car", bus: "Bus" },
    from: "Travelling from",
    fromPlaceholder: "City",
    arrival: "Arriving",
    number: { flight: "Flight number", train: "Train number" },
    departure: "Leaving",
    pickup: "Need a pickup from the airport or station?",
    yes: "Yes",
    no: "No",
    save: "Save travel details",
    later: "I'll add this later",
  },
  /** Date pickers open around the wedding (14–16 Feb 2027). */
  arrivalDates: { min: "2027-02-08", max: "2027-02-16" },
  departureDates: { min: "2027-02-14", max: "2027-02-22" },
  errors: {
    name: "Please enter your name.",
    phone: "Please enter a 10-digit mobile number.",
    taken: "This number has already sent an RSVP from another phone. To change it, please call the family — their numbers are at the end of the invitation.",
    offline: "We couldn't save that — please check your connection and try again.",
    notConnected: "RSVP isn't switched on yet.",
    retry: "Try again",
  },
};

/**
 * The guests' shared photos (GuestPhotos.tsx). Sharing opens once the family switches it on; until then the
 * page says so.
 */
export const guestPhotos = {
  eyebrow: "Shared by our guests",
  title: "Guest Photos",
  emptyTitle: "Your photos will live here",
  emptyBody: "Soon you'll be able to share the moments you capture at the celebrations, and see everyone else's.",
};
