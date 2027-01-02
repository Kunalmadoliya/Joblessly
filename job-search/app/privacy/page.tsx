import { LegalPage, SUPPORT_EMAIL } from "@/components/legal-page";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";
import { pageMeta } from "@/lib/page-meta";

export const metadata = pageMeta({
  path: "/privacy",
  title: "Privacy policy",
  description: "What Joblessly keeps from your account, resume and Gmail, who helps process it, and how to delete it.",
});

// Forwarding is shown only where it is set up, so the policy never describes a feature people can't use.
const forwardingOn = Boolean(process.env.INBOUND_ADDRESS && process.env.INBOUND_WEBHOOK_SECRET);

export default function Page() {
  return (
    <LegalPage title="Privacy policy" updated="1 January 2027">
      <section>
        <p>
          Joblessly (&ldquo;we&rdquo;) helps job seekers find the HR emails and phone numbers companies publish, write emails, and send them from their own Gmail.
          This policy explains what we collect, why, and the choices you have. Questions: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      </section>

      <section>
        <h2>What we collect</h2>
        <ul>
          <li><strong>Account:</strong> your name and email address, and your profile picture if you sign in with Google. If you sign up with a password, we store it only in hashed form.</li>
          <li><strong>Sign-in records:</strong> the IP address and browser used for each session, to keep accounts secure.</li>
          <li><strong>Profile and resume:</strong> the details you enter or that we read from the resume you upload (for example headline, skills, city, phone), and the resume file.</li>
          <li><strong>Your work in the app:</strong> companies you save, notes, call logs, reminders, facts and requests saved to improve your drafts, how many credits you use, and the emails you write and send through Joblessly.</li>
          <li><strong>Payments:</strong> handled by Razorpay. We keep the plan, amount, payment status and Razorpay&rsquo;s order and payment ids, never your card or bank details.</li>
        </ul>
      </section>

      <section>
        <h2>Gmail data</h2>
        <p>
          If you connect Gmail, we ask Google for permission to <strong>send email on your behalf</strong> (gmail.send). We use it only to send the emails you write or
          edit in Joblessly, from your own address, when you press Send or approve them. If you choose to attach your resume, we attach that file.
        </p>
        <ul>
          <li>We keep a copy of each email you write in Joblessly, with the address it went to, when it was sent, and the message and thread ids Gmail gives us, so you can see it in the app.</li>
          <li>Google gives us access tokens so we can work for you. We store them encrypted.</li>
          <li>To write a draft, OpenAI gets your name, details from your Joblessly profile and resume (such as skills, projects, city and phone), what you ask the draft to mention, any job description you paste, your writing style settings, and the company&rsquo;s public details.</li>
          <li>If you turn on &ldquo;Learn from emails I send&rdquo;, or paste an email you like, OpenAI also gets that text to describe how you write. We use up to 5 recent emails that you wrote or edited in Joblessly, and first remove links, email addresses, phone numbers and the names of the companies you wrote to through Joblessly. We don&rsquo;t read your Gmail for this. It is off until you turn it on.</li>
        </ul>
        {INBOX_ACCESS ? (
          <>
            <p><strong>If you also allow inbox access</strong></p>
            <p>
              Replies, All mail and Job Alert Autopilot need a second, optional Gmail permission: <strong>read and change your mail</strong> (gmail.modify). We ask for it
              only when you choose Allow inbox access or connect Gmail from one of those pages. Sending works without it.
            </p>
            <ul>
              <li><strong>What we read:</strong> while sorting is on, we check your recent mail about every 10 minutes to find company replies and job alerts. When you add a job site, we look for its alerts from the last 30 days. We also read the emails you open in Joblessly.</li>
              <li><strong>What we change:</strong> we add a &ldquo;Joblessly/Company replies&rdquo; label to replies from companies. We do not delete your mail.</li>
              <li><strong>What we keep:</strong> the sender, subject, one-line preview, date, and how we sorted each email we check, and the jobs found in an alert (such as role, company, location, pay and link). If you correct how an email was sorted, we keep that correction to sort your mail better. We do not save the full text of your mail or its attachments.</li>
              <li><strong>What OpenAI gets:</strong> when our own rules can&rsquo;t sort an email or read a job alert, we send its sender, subject and text to OpenAI to do it. We do not use it to train AI models.</li>
              <li><strong>Companies in your job alerts:</strong> if you choose to scan one, we search for it by name, like any company you type in. The public details we find can be saved to the shared directory. Your email, and the fact that you got the alert, are not.</li>
              <li><strong>Stopping:</strong> turn off sorting in Settings, or disconnect Gmail. Disconnecting deletes the sorted emails and corrections. The jobs found in alerts are deleted with your account.</li>
            </ul>
          </>
        ) : (
          <p>
            We cannot read, search, change or delete the mail in your Gmail account, and nothing from it is sent to OpenAI or any other AI provider. The sender, subject,
            one-line preview and reply summary kept from when inbox sorting was offered are deleted when you disconnect Gmail or delete your account.
          </p>
        )}
        <p>
          <strong>Limited Use.</strong> Joblessly&rsquo;s use and transfer of information received from Google APIs adheres to the{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>, including the
          Limited Use requirements. We use this data only to run the features described above for you. We do not sell it, use it for advertising, or use it to train AI
          models, and no person reads it unless you ask us to for support, it is needed for security, or the law requires it. Your emails are never
          added to the shared company directory.
        </p>
      </section>

      {forwardingOn && <section>
        <h2>Job alerts you forward to us</h2>
        <p>
          If you use Job Alert Autopilot, you get a private Joblessly address and can set your mail to forward job alerts to it. We read only alerts from the job
          portals you pick, using OpenAI where needed, and keep the job details (role, company, location, pay, experience and job link). The forwarded email itself is
          deleted within about two days. This does not use Google&rsquo;s APIs.
        </p>
      </section>}

      <section>
        <h2>The shared company directory</h2>
        <p>
          When you search a company, its public details (name, website, a short description, and work emails or phone numbers found on its website or on other public web pages) are saved
          so one search serves everyone. We never share who you are, your notes, your emails, your outcomes, or
          anything from your Gmail. Counts like &ldquo;added by 5 job seekers&rdquo; appear only when at least 3 people contributed. A company, or a person whose
          contact is listed, can ask us to remove it at any time by writing to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      </section>

      <section>
        <h2>Who processes data for us</h2>
        <ul>
          <li>Google (sign-in and Gmail), Better Auth (sign-in security and account dashboard, including sign-in activity), OpenAI (writing drafts, reading resumes, summarising companies{INBOX_ACCESS && ", sorting mail and reading job alerts if you allow inbox access"}{forwardingOn && " and reading forwarded job alerts"}), ImageKit (resume file storage), Neon (database), a Redis cache, Inngest (background jobs), Tavily (reading company websites and public web search for contacts), Razorpay (payments), and our hosting provider.</li>
        </ul>
        <p>Each receives only what it needs to do its job. Some of them store or process data outside India. We do not sell personal data.</p>
      </section>

      <section>
        <h2>Cookies</h2>
        <p>
          We use cookies to keep you signed in and to remember your sidebar size, and your browser&rsquo;s storage to remember your theme. We do not use advertising
          cookies. Razorpay may set its own cookies when you pay.
        </p>
      </section>

      <section>
        <h2>Your choices</h2>
        <ul>
          <li>Disconnect Gmail in the app: we ask Google to revoke our access and delete the tokens we hold. Your drafts and sent emails stay in Joblessly unless you tick the box to delete them too.</li>
          <li>Edit or clear your profile, resume and saved memories in Profile.</li>
          <li>Delete your account in Settings: your profile, resume, board, emails and payment records are deleted from Joblessly. Emails you already sent stay in your Gmail.</li>
          <li>Ask us for a copy of your data, a correction, or anything else about your privacy at <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</li>
          <li>You can also remove access any time at <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">myaccount.google.com/permissions</a>.</li>
        </ul>
      </section>

      <section>
        <h2>Security and retention</h2>
        <p>
          Data is sent over HTTPS and Google tokens are stored encrypted. We keep your data while your account is active and delete it when you delete your account.
          Public company details stay in the shared directory, without any link to you. If an admin changed your account, a short record of that change is kept.
          Razorpay keeps its own payment records as the law requires. Files that turn out not to be a readable resume are deleted.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>If this policy changes in a meaningful way, we will update the date above and tell you by email or in the app.</p>
      </section>
    </LegalPage>
  );
}
