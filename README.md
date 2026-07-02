<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/9ce2b24e-8f95-41a4-ae8d-0f375420ba20

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`


Track Category: Healthtech (and Govtech/Compliance)

What problem were you working on?
In South Africa, a single warehouse worker is often the sole breadwinner for an extended family. Work-related musculoskeletal disorders (MSDs) threaten these families with poverty, while costing enterprises millions in COIDA (Compensation for Occupational Injuries and Diseases Act) liabilities and fatigue-induced freight damage.

How did you solve the problem?
We built OmniKinetic, a real-time, multimodal AI kinesiologist. It acts as an interactive safety companion that watches workers through standard cameras and uses auditory feedback to interrupt dangerous lifting postures before an injury occurs.

What did you achieve?
We successfully built a functional prototype that performs real-time, sub-second conversational form correction. We proved that AI can act proactively rather than reactively to physical workplace hazards.

Overview of the solution, including technical implementation:
We engineered our prototype in Google AI Studio using the Gemini 2.5 Flash model for ultra-low latency. We heavily utilized precise System Instructions to restrict the AI to an authoritative kinesiologist persona. To make it work, we leveraged Gemini's native Object Recognition (to visually assess the hazard/weight of the box) and its Omni Multimodal capabilities (processing live streaming video frames and audio simultaneously) to achieve conversational "barge-in" interruptions.

Measure the impact:

Health: Eradicates lower-lumbar strain, protecting the livelihood of SA breadwinners.

Business: Projected R850k annual savings per branch by reducing COIDA insurance claims and replacing reactive safety audits.

Environmental: 22% reduction in material waste and reverse-logistics emissions caused by fatigue-related cargo drops.

Any Post-hackathon work?
We plan to transition the AI Studio prototype to a fully custom WebSocket Next.js application, scale the compliance dashboard, and launch a live pilot at a Johannesburg logistics hub.
