# RPM package for Fedora, openSUSE and others. scripts/package.js fills in the @NAMES@.
# The program is already compiled, and stripping it would break it.
%global debug_package %{nil}
%global __os_install_post %{nil}

Name:     ssce2
Version:  @VERSION@
Release:  1
Summary:  Annotate screenshots and images
License:  MIT
URL:      https://github.com/HamptonNorth/ssce2
AutoReqProv: no
Requires: glibc
Requires: (kdialog or zenity)
Suggests: spectacle

%description
Adds arrows, text, highlights and more to screenshots.
SSCE2 opens its window with Brave, Chrome, Chromium or Edge, so install one of them too.

%install
cp -a @FILES@/. %{buildroot}/

%files
@LIST@
