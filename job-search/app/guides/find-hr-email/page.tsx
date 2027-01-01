import Link from "next/link";
import { GuidePage, Pairs, ScamNote, Template } from "@/components/landing/guide";
import { GUIDES, guidePath } from "@/lib/guides";
import { guideMeta } from "@/lib/page-meta";

const guide = GUIDES.findEmail;
export const metadata = guideMeta(guide);

export default function Page() {
  return (
    <GuidePage
      guide={guide}
      answer="Check the company’s careers and contact pages first. If no HR email is there, look at its job posts, then Google and LinkedIn. Guess an address like careers@company.com only when nothing is published. If all that fails, call the main number and ask."
      sections={[
        ["website", "1. The company’s website"],
        ["job-posts", "2. Its job posts"],
        ["google", "3. Google"],
        ["linkedin", "4. LinkedIn"],
        ["guess", "5. A careful guess"],
        ["call", "6. A phone call"],
        ["real", "Is the email real?"],
        ["next", "What to do with it"],
      ]}
    >
      <h2 id="website">1. Look at three pages on the company’s website</h2>
      <p>Most published HR emails are on one of these pages. The links are usually at the bottom of the home page.</p>
      <ul>
        <li><strong>Careers or Jobs.</strong> Read to the end. The email is often in a last line like “Didn’t find a role? Send us your resume”.</li>
        <li><strong>Contact us.</strong> Bigger companies list a separate address for jobs. Smaller ones have one address for everything.</li>
        <li><strong>About or Team.</strong> Small companies sometimes name the person who handles hiring.</li>
      </ul>
      <p>You may find several addresses. They don’t all reach the hiring team:</p>
      <Pairs
        head={["Address", "Should you use it?"]}
        rows={[
          ["careers@, jobs@, recruitment@, talent@", "Yes. This is the best one. It goes to the people who hire."],
          ["hr@", "Yes. HR also handles staff questions here, so write a clear subject line."],
          ["info@, contact@, hello@", "Yes, for a small company. Ask them to pass your resume to the right person."],
          ["support@, sales@, press@", "No. These teams can’t help, and your email is likely to be ignored."],
          ["investors@, grievance@", "No. These are for legal and shareholder matters."],
        ]}
      />

      <h2 id="job-posts">2. Read the company’s job posts, even old ones</h2>
      <p>Search the company’s name on LinkedIn, Naukri, Indeed and Internshala. Open the full post and check the last few lines. Many posts end with “share your CV at” and an address.</p>
      <p>A post that closed months ago is still useful. The job is gone, but a shared address like careers@ often stays the same.</p>

      <h2 id="google">3. Search Google the right way</h2>
      <p>A plain search for “company HR email” often shows sites that sell contact lists. These searches work better. Replace the example name and address with the company’s own.</p>
      <ul>
        <li><code>site:company.com careers email</code> searches only the company’s website.</li>
        <li><code>site:company.com &quot;send your resume&quot;</code> finds the exact words on its pages.</li>
        <li><code>&quot;Company Name&quot; walk-in HR contact</code> finds walk-in notices, which often name a person.</li>
        <li><code>&quot;Company Name&quot; campus hiring contact email</code> finds notices shared with colleges.</li>
      </ul>

      <h2 id="linkedin">4. Ask a recruiter on LinkedIn</h2>
      <p>Open the company’s LinkedIn page, go to People, and search for “talent acquisition”, “recruiter” or “HR”. Pick someone who works in your city or hires for your kind of role. Then send a short note that asks for one thing:</p>
      <Template title="LinkedIn note">{`Hi [Name], I'm a [year] [degree] graduate looking for a [role] job at [company]. Could you tell me the right email for my resume? Thank you.`}</Template>
      <p>Don’t ask for a job in the first message. An email address is a small favour, so it is easier to say yes to.</p>

      <h2 id="guess">5. Guess the address, but carefully</h2>
      <p>If nothing is published, try the common ones: careers@, hr@, then jobs@, followed by the company’s own domain.</p>
      <p>If you know how one employee’s address looks, you can copy the pattern. When a sales contact is priya.sharma@company.com, a recruiter called Rahul Verma is probably rahul.verma@company.com.</p>
      <ul>
        <li><strong>Check the domain.</strong> Some companies use one domain for the website and another for email. Any published address shows you the right one.</li>
        <li><strong>Try one address at a time.</strong> If it’s wrong, you usually get an “Address not found” email soon after. Then try the next one.</li>
        <li><strong>Don’t send to ten guesses at once.</strong> Many failed emails can make Gmail treat you as a spammer.</li>
      </ul>

      <h2 id="call">6. Call and ask</h2>
      <p>This is the step most people skip, and it takes a minute. Call the office number on the contact page:</p>
      <Template title="Asking for the HR email">{`Hello, my name is [your name]. I'd like to send my resume for a [role] position. Could you please tell me the right email address for HR?`}</Template>
      <p>Repeat the address back, letter by letter. If you’re nervous, our guide on <Link href={guidePath(GUIDES.callHr)}>how to call HR as a fresher</Link> has full scripts.</p>

      <h2 id="real">Check that the email is real</h2>
      <ul>
        <li>The part after the @ should match the company’s website. Be careful with small changes, like company-careers.com in place of company.com.</li>
        <li>A large company won’t hire from a Gmail or Yahoo address. A very small business might, so check it on a phone call.</li>
        <li>If the address came from a forwarded message or a list, find it on the company’s own site before you send your resume.</li>
      </ul>
      <ScamNote />
      <p>Skip the “5,000 HR emails” lists sold online. You can’t tell how old they are, and everyone who bought one is writing to the same people.</p>

      <h2 id="next">What to do once you have the email</h2>
      <p>Send one short email about one role, with your resume attached as a PDF. You can start from our <Link href={guidePath(GUIDES.coldEmail)}>cold email templates for freshers</Link>. If you hear nothing, <Link href={guidePath(GUIDES.followUp)}>follow up</Link> after four or five working days.</p>
    </GuidePage>
  );
}
