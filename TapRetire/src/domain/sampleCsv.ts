// A made-up spreadsheet export in the column layout the CSV importer reads.
export const sampleCsv = `Transaction date,Contribution year,Account ,Transaction type,Back door Roth,Mega back door,Amount ,Comments,Year Limit,Total,Can withdraw
2/9/24,2023,Harbor: Roth IRA,Contribution,,,6000,,6500,6000,Anytime
12/30/24,,Summit: Roth IRA,Conversion ,Yes: Step 2,,6500,5 year rule applies,,,01/01/2029
1/13/26,,Summit: Roth IRA,Conversion ,Yes: Step 2,,6500,5 year rule applies,,,01/01/2030
,2024,Northwind: Pre-tax 401K,Contribution,,,9500,,,,
01/05/26,,Bluepeak: Pre-tax 401K,Roll-in,,,26000,"Includes Northwind pre-tax contributions and earnings",,,
,2024,Northwind: Roth 401K,Contribution,,,7500,,,,1/1/29 from Either Harbor or Roth IRA
01/05/26,,Lakeside : Roth IRA,Roll over ,,Yes: Step 2,32000,"Mega backdoor rollover",,,Anytime once rolled over to Roth IRA
01/15/26,,Lakeside: Roth IRA,In service withdrawal ,,Yes: Step 2,"10,000.00",In-service rollover posted; available after rollover processing,,,Anytime
,2025,Bluepeak: Pre-tax 401K,Contribution ,,,7800,,,,
,2025,Fabrikam: 401K,Contribution ,,,2500,,,,`;
