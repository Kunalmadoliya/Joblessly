import Link from "next/link";
import { GuidePage, Pairs, Template } from "@/components/landing/guide";
import { GUIDES, guidePath } from "@/lib/guides";
import { guideMeta } from "@/lib/page-meta";

const guide = GUIDES.followUp;
export const metadata = guideMeta(guide);

export default function Page() {
  return (
    <GuidePage
      guide={guide}
      answer="Wait four or five working days after a cold email, and about a week after an application. Reply in the same email thread, keep it to three or four lines, and add one new thing. If there is still no answer after a second follow-up, move on."
      sections={[
        ["when", "How long to wait"],
        ["write", "How to write it"],
        ["cold", "After a cold email"],
        ["application", "After applying"],
        ["interview", "After an interview"],
        ["last", "The last follow-up"],
        ["avoid", "What to avoid"],
        ["silence", "What silence means"],
      ]}
    >
      <p>Most unanswered emails aren’t a “no”. They arrived on a busy day and slipped down the list. One polite reminder is normal. Five of them are not.</p>

      <h2 id="when">How long to wait</h2>
      <p>There is no official rule. These gaps give people enough time and still keep you in their mind. Count working days, so skip weekends and holidays.</p>
      <Pairs
        head={["After", "Follow up"]}
        rows={[
          ["A cold email", "After 4 to 5 working days. Once more a week later, then stop."],
          ["A job application", "After about a week. If the post gives a closing date, wait until a few days after it."],
          ["A phone call", "Email the same day. Then treat it like a cold email."],
          ["An interview", "Send a thank-you the same day. If they gave you a date, ask 2 working days after it passes. If not, ask after 5."],
          ["A promised offer letter", "After 3 working days. A short phone call is fine here."],
        ]}
      />
      <p>If the company asks applicants not to get in touch, respect that.</p>

      <h2 id="write">How to write it</h2>
      <ul>
        <li><strong>Reply to your own email.</strong> The old message and your resume stay below it, so nobody has to search.</li>
        <li><strong>Say what it’s about in the first line.</strong> Don’t assume they remember you.</li>
        <li><strong>Add one new thing.</strong> A finished project, a certificate, or the date you can join.</li>
        <li><strong>Ask one question they can answer in a few words.</strong></li>
      </ul>

      <h2 id="cold">After a cold email</h2>
      <Template title="Follow-up to a cold email">{`Hi [Name],

I wrote last week about a [role] job at [company].

Since then I've [one new thing]: [link].

Are you hiring freshers for this role? If someone else handles this, could you point me to them?

Regards,
[Your name]`}</Template>

      <h2 id="application">After a job application</h2>
      <Template title="Follow-up to an application" subject="[Role] application, sent on [date]">{`Hi [Name],

I applied for the [role] position on [date] and I'm still very interested.

I've worked with [main skill from the post] in [project or internship], so I think I could help with [one task from the post].

Is the role still open? I can send anything else you need.

Regards,
[Your name]
[Phone number]`}</Template>

      <h2 id="interview">After an interview</h2>
      <p>Send a short thank-you the same day. Then wait for the date they gave you.</p>
      <Template title="Follow-up after an interview">{`Hi [Name],

Thank you again for the interview for the [role] position on [date]. I enjoyed hearing about [one thing you talked about].

You mentioned I'd hear back by [date]. Is there any update, or anything more you need from me?

Regards,
[Your name]`}</Template>

      <h2 id="last">The last follow-up</h2>
      <p>Make it easy to say “not now”. This one often gets a reply because it asks for so little.</p>
      <Template title="Last follow-up">{`Hi [Name],

I don't want to fill your inbox, so this is my last note about the [role] position.

If it's not the right time, no problem. May I write again in a few months?

Thank you,
[Your name]`}</Template>

      <h2 id="avoid">What to avoid</h2>
      <ul>
        <li>“Just checking in” with nothing else. Say what you want to know.</li>
        <li>Sounding upset: “I have emailed you three times”.</li>
        <li>Writing on email, LinkedIn and WhatsApp on the same day. Choose one.</li>
        <li>A new email thread every time. They lose the history.</li>
      </ul>

      <h2 id="silence">What silence means</h2>
      <p>Often the role was filled, paused or never approved, and nobody told the applicants. You can’t see that from outside, so don’t read it as a judgement on you. Keep a simple list of each company, the date you wrote and the date to follow up. Then spend your time on the next company.</p>
      <p>If you have a phone number, a call can settle it in a minute. Here’s <Link href={guidePath(GUIDES.callHr)}>how to call HR as a fresher</Link>. And if your first email could be stronger, start from these <Link href={guidePath(GUIDES.coldEmail)}>cold email templates</Link>.</p>
    </GuidePage>
  );
}
