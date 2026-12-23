"""Settings consumed by dmgbuild, with a localized Finder Applications alias."""
import os

application = defines['application']
app_name = os.path.basename(application)
files = [application]
symlinks = {'Applications': '/Applications'}
icon = os.path.join(application, 'Contents', 'Resources', 'Workshop.icns')
icon_locations = {app_name: (137, 129), 'Applications': (423, 129)}
hide_extensions = [app_name]
background = defines['background']
window_rect = ((220, 190), (560, 284))
icon_size = 114
text_size = 14
format = 'UDZO'
compression_level = 9
