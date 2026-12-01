/* I'm Still Mine — deployment settings. Loaded before every other script.

   IMSM_API_BASE   Where the detection API lives.
                   ''  (default) = same origin: the page calls /api/v1/... on the server that serves it.
                   'https://imstillmine.com' = another origin, e.g. for a copy (no trailing slash). That server must answer
                   CORS preflights for this site's origin (headers Content-Type and X-IMSM-Client), and the
                   Content-Security-Policy must allow it in connect-src — both in the <meta> tag of
                   index.html and in your web server's header. install.sh and deploy/make-static-zip.sh
                   do both for you.
   IMSM_HEATMAPS   Ask the server for the beta heat maps (false by default). Leave false on a public site:
                   detailed maps would help someone tune fakes. They never change the verdict.
   IMSM_EXIT_URL   Where the "Quick exit" buttons go. Use a neutral, very common page.
   IMSM_BRAND      Optional branding for sites that host a copy (in a subfolder, a subdomain or their own domain):
                   siteName          replaces "I’m Still Mine" in the page texts and the tab title
                   logoUrl           '' = the built-in logo; or a relative path / https URL of your logo
                   contactEmail      replaces contact@imstillmine.com in the texts
                   showMirrorNotice  small footer line "Based on the free I’m Still Mine project". This file is
                                     imstillmine.com's own, so it is false here: a copy (fork, Pages,
                                     Netlify, static host) must set it to true. install.sh does it for you.
   The page uses relative paths only: the folder can be served from any subfolder, e.g. example.org/aide/.
   imstillmine.com serves the site and its API from the same origin, so this file keeps '' (same origin).
   A copy hosted elsewhere sets 'https://imstillmine.com' (the API is under /api/v1/ there); it only answers
   sites whose origin has been registered with us and approved (CORS): see "For webmasters" in README.md. */
window.IMSM_API_BASE = '';
window.IMSM_HEATMAPS = false;
window.IMSM_EXIT_URL = 'https://www.google.com/search?q=m%C3%A9t%C3%A9o';
window.IMSM_BRAND = {
  siteName: 'I’m Still Mine',
  logoUrl: '',
  contactEmail: 'contact@imstillmine.com',
  showMirrorNotice: false   // imstillmine.com itself; copies set this back to true
};
