-- SSCE2.app. macOS sends an app the files to open as events, not as arguments,
-- so this small script receives them and starts the real program with them.

on startWith(arguments)
	set program to quoted form of (POSIX path of (path to me) & "Contents/MacOS/ssce2")
	do shell script program & arguments & " > /dev/null 2>&1 &"
end startWith

on run
	startWith("")
end run

on open theFiles
	-- SSCE2 edits one image at a time
	startWith(" " & quoted form of (POSIX path of (item 1 of theFiles)))
end open
