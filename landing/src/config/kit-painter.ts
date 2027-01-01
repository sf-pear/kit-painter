/** What the Kit Painter page links to. Empty: that part isn't on the page, and search engines are told to skip it. */
export const KIT_PAINTER = {
  /** Where the app is online. */
  appUrl: import.meta.env.DEV ? 'http://localhost:5199/' : '',
  /** Who made it: named at the top and the bottom of the page. */
  maker: {
    name: 'Sabrina Pereira',
    email: 'sabrina@tinydevhouse.com',
    site: 'Tiny Dev House',
    url: 'https://tinydevhouse.com/',
  },
  signup: {
    /** The Loops form, such as https://app.loops.so/api/newsletter-form/... (safe to show in the page). */
    form: '',
    /** The id of the public Loops list for Kit Painter. */
    list: '',
  },
};
