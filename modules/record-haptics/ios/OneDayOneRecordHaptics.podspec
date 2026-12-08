Pod::Spec.new do |s|
  s.name = 'OneDayOneRecordHaptics'
  s.version = '1.0.0'
  s.summary = 'Record feedback haptics for ONE DAY ONE'
  s.license = { :type => 'MIT' }
  s.author = 'ONE DAY ONE'
  s.homepage = 'https://github.com/keonmon/one_day_one'
  s.source = { :git => 'https://github.com/keonmon/one_day_one.git' }
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
