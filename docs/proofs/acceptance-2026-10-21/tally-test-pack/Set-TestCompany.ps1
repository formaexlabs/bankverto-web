# Changes only the two local synthetic XML files. Does not contact Tally.
$companyName = Read-Host 'Exact name of your disposable Tally test company'
if ([string]::IsNullOrWhiteSpace($companyName)) { throw 'Company name is required' }
foreach ($fileName in @('01-test-ledgers.xml', '02-vouchers.xml')) {
  $filePath = Join-Path $PSScriptRoot $fileName
  $document = New-Object System.Xml.XmlDocument
  $document.Load($filePath)
  $document.SelectSingleNode('//SVCURRENTCOMPANY').InnerText = $companyName
  $document.Save($filePath)
}
Write-Host 'Company names set. These files contain synthetic data only.'
