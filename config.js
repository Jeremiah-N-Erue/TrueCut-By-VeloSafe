/* ============================================================
   TrueCut by VeloSafe — runtime configuration
   ------------------------------------------------------------
   The publishable key is safe to ship in a static site: it can
   only INSERT into the waitlist table (no reads, no updates, no
   deletes). Never put the service_role key here.
   ============================================================ */
window.TRUECUT_CONFIG = {
  SUPABASE_URL: "https://pntlafbwzxmssyqchymg.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_d6aolfR-JwgAPYWjjG7tdA_QhmUmIRg",

  /* Shown in the footer, on both legal pages, and in every form
     error message that asks the visitor to contact us directly. */
  CONTACT_EMAIL: "velosafetechnologies@gmail.com",

  /* Founder LinkedIn profile URL. The link beside the founder name
     opens in a new tab and does not render at all while this is empty. */
  FOUNDER_LINKEDIN: "https://www.linkedin.com/in/jeremiah-ndidi-erue"
};
