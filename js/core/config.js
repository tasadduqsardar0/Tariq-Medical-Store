/* config.js - project switches.
   DEMO_MODE true  = demo data (25 medicines, batches, customers, sales...) is loaded automatically after the first login.
   DEMO_MODE false = the system starts completely empty. Set it to false before giving the system to the client. */
/* Auto logout: the login ends when the tab or browser is closed, and also after IDLE_LOGOUT_MINUTES without any activity.
   A warning is shown IDLE_WARNING_SECONDS before the logout. */
window.APP_CONFIG = { DEMO_MODE: true, IDLE_LOGOUT_MINUTES: 30, IDLE_WARNING_SECONDS: 120 };
