# Search-result snippets: Photon self-hosting cost gap-fill

Search date: 2026-12-08. These pages were not fetched; snippets are leads only and do not establish exact Singapore pricing.

## Singapore cloud VM comparison

- URL: https://kenneth.co.kr/prices/singapore?lang=en
- Title: Singapore cloud server price comparison — 2 vCPU / 4 GB and more, per month · 6 clouds | CloudCompare
- Search snippet: “Collected 2026-11-30. Official on-demand list prices for the same vCPU and memory, side by side. Each cell is that cloud's cheapest instance type for the size (shared/burstable excluded · Linux).”
- Use: comparison index only. Search result did not expose the 64-GB row’s prices; not an official cloud billing source.

## AWS EC2 Singapore instance listings

- URL: https://instances.usage.ai/aws/ec2/region/ap-southeast-1
- Title: AWS EC2 prices in Asia Pacific (Singapore) (ap-southeast-1) · Usage AI
- Search snippet: Search result identifies the region and says it lists On-Demand prices, but did not show the price for an 8-vCPU/64-GiB instance.
- Use: non-primary lead for regional instance matching; verify against AWS pricing calculator or official price list.

- URL: https://comparecloudservices.com/providers/aws/services/amazon-ec2/pricing/r7i-2xlarge
- Title: r7i.2xlarge price: $0.5292 per hour - Amazon EC2
- Search snippet: Describes `r7i.2xlarge` as 8 vCPUs and 64 GiB, at $0.5292/hour on Linux in `us-east-1`.
- Use: identifies a plausible capacity match and a US-region rate only. This is not the requested Singapore rate and is not the AWS official pricing page.

## Google Compute Engine Singapore machine listings

- URL: https://gcloud-compute.com/n2-highmem-8.html
- Title: n2-highmem-8 - Google Cloud Compute Machine
- Search snippet: Identifies `n2-highmem-8` as a Google Compute Engine machine type with 8 vCPU and 64 GB memory.
- Use: machine shape only; third-party listing and result did not state a Singapore price.

- URL: https://instances.usage.ai/gcp/compute/region/asia-southeast1
- Title: GCP Compute Engine prices in Singapore (asia-southeast1) · Usage AI
- Search snippet: Identifies Singapore region `asia-southeast1` and says it lists machine types and On-Demand prices, but result did not show the `n2-highmem-8` price.
- Use: non-primary lead for regional instance matching; verify with Google Cloud pricing tools.

## Disk and data-transfer pricing references

- URL: https://aws.amazon.com/ebs/pricing/
- Title: Amazon EBS pricing
- Search snippet: “With Amazon Elastic Block Store (EBS), you are charged based…” and links to the official EBS pricing schedule.
- Use: confirms disk billing is a separate line item; regional volume type and provisioned GB/IOPS must be priced for the selected setup.

- URL: https://cloud.google.com/compute/disks-image-pricing
- Title: Disk and image pricing | Google Cloud
- Search snippet: The page describes Compute Engine disks and images and does not cover VM instances or networking.
- Use: confirms disk is priced separately from VM compute; obtain the selected disk type/rate for `asia-southeast1`.

- URL: https://cloud.google.com/vpc/network-pricing?hl=en
- Title: Network pricing | Google Cloud
- Search snippet: Describes Google Cloud networking prices, including charges that apply during and after the Free Trial.
- Use: official network pricing entry point; egress volume and destination determine the relevant costs.

- URL: https://aws.amazon.com/about-aws/global-infrastructure/global-network/faqs/
- Title: AWS Global Network FAQs
- Search snippet: Includes AWS answers on data-transfer fees, charges, and billing.
- Use: general reference only; check current Singapore-specific outbound pricing for the deployment.
