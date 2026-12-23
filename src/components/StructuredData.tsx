import { APP_NAME, APP_TAGLINE, DEVELOPER } from "@/lib/developer";
import { APP_ID, PERSON_ID, PORTFOLIO_URL, siteUrl } from "@/lib/site";

const REPO = `${DEVELOPER.github}/outlay-expense-tracker`;

export default function StructuredData() {
  const graph = [
    {
      "@type": "SoftwareApplication",
      "@id": APP_ID,
      name: APP_NAME,
      alternateName: `${APP_NAME} by ${DEVELOPER.name}`,
      url: `${siteUrl}/`,
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web",
      description: APP_TAGLINE,
      inLanguage: "en-IN",
      image: `${siteUrl}/opengraph-image`,
      screenshot: `${siteUrl}/opengraph-image`,
      offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
      author: { "@id": PERSON_ID },
      creator: { "@id": PERSON_ID },
      sameAs: [REPO],
      isBasedOn: {
        "@type": "SoftwareSourceCode",
        name: `${APP_NAME} source`,
        codeRepository: REPO,
        programmingLanguage: "TypeScript",
        license: "https://opensource.org/licenses/MIT",
        author: { "@id": PERSON_ID },
      },
      featureList: [
        "Unlocks password-protected credit card statement PDFs",
        "Validates parsed totals against the totals printed on the statement",
        "Imports statements from Gmail with a script in the user's own account",
        "Categorises transactions and tracks payment due dates",
        "Reports spend by card, category and month",
      ],
    },
    {
      "@type": "Person",
      "@id": PERSON_ID,
      name: DEVELOPER.name,
      url: `${PORTFOLIO_URL}/`,
      image: `${siteUrl}${DEVELOPER.photo}`,
      jobTitle: "Engineering Lead and Full-Stack Engineer",
      sameAs: [`${PORTFOLIO_URL}/`, DEVELOPER.github, DEVELOPER.linkedin],
    },
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      url: `${siteUrl}/`,
      name: APP_NAME,
      alternateName: ["Outlay Expense Tracker", `${APP_NAME} by ${DEVELOPER.name}`, new URL(siteUrl).host],
      description: APP_TAGLINE,
      inLanguage: "en-IN",
      about: { "@id": APP_ID },
      publisher: { "@id": PERSON_ID },
      author: { "@id": PERSON_ID },
      copyrightHolder: { "@id": PERSON_ID },
    },
  ];

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c"),
      }}
    />
  );
}
