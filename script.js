var map = L.map('map').setView([49.283, -123.13], 15);
var count = 1;
var markers = []; 
var routeLayer = null; 
var dayCount = 1;
var pendingRestorePlacements = null; 

var pixelsPerMinute = 2;
var pixelsPerHour = 120; //2px per minute
var headerOffset = 27; 

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    referrerPolicy: "strict-origin-when-cross-origin"
}).addTo(map); //from leafletjs quick start guide

//ensures there will always be a time axis
window.onload = function() {
    updateTimeAxis();
}

function updateTimeAxis() {
    var axis = document.getElementById("time-axis");
    axis.innerHTML = ""; 
    
    var input = document.getElementById("start-time-input");
    var startHour = parseInt(input.value);
    
    //days must start from 0 to 23 hour using military time
    if(startHour < 0 || isNaN(startHour)) {
        startHour = 0;
        input.value = 0;
    }
    if(startHour > 23) {
        startHour = 23;
        input.value = 23;
    }
    
    var h = startHour;
    var maxHour = 24; //always stops at midnight
    
    //label generation every hour
    while(h < maxHour) {
        var div = document.createElement("div");
        div.className = "time-marker";
        div.innerText = h + ":00";
        axis.appendChild(div);
        h++;
    }

    var totalHours = 24 - startHour;
    var totalHeight = (totalHours * 120) + headerOffset;

    var days = document.getElementsByClassName("day-column");
    var d = 0;

    //draw lines for every day column
    while(d < days.length) {
        days[d].style.height = totalHeight + "px";
        drawGridLines(days[d], startHour); //draw lines for column d
        d++;
    }
}

function drawGridLines(column, startHour) {
    //remove all old grid lines
    var oldLines = column.getElementsByClassName("grid-line");

    //loop through all lines and remove them
    //loop backwards because list will shrink as items are removed
    var r = oldLines.length - 1;
    while(r >= 0) {
        oldLines[r].remove();
        r--;
    }

    var h = 0; 
    var totalHours = 24 - startHour;

    //loop to and including the last hour
    while(h <= totalHours) {

        //calculate line height
        var topPos = headerOffset + (h * 120);
        
        //creating line
        var line1 = document.createElement("div");
        line1.className = "grid-line";
        line1.style.top = topPos + "px";
        column.appendChild(line1);

        //creating half hour line
        //not <= because we don't need a 24:30 dashed line
        if (h < totalHours) {
            var halfPos = topPos + 60; //+60 pixels for 30min
            var line2 = document.createElement("div");
            line2.className = "grid-line half-hour-line";
            line2.style.top = halfPos + "px";
            column.appendChild(line2);
        }

        h++;
    }
}

map.on('click', onMapClick);

function onMapClick(e) {
    addMarker(e.latlng);
}

function onClickAdd(){
    var lat = document.getElementById("lat").value;
    var lng = document.getElementById("long").value;
    //clears input values
    document.getElementById("lat").value = "";
    document.getElementById("long").value = "";
    addMarker({lat:lat, lng:lng});
}

function addMarker(latlng){
    var newMarker = L.marker(latlng, {draggable: true}).addTo(map);
    newMarker.bindPopup(`Point ${count}`).openPopup(); //adds a popup identifying each marker
    markers.push(newMarker); //adds markers to a list
    count++;
}


function clearMap() {
    var i = 0;
    while(i < markers.length) {
        map.removeLayer(markers[i]);
        i++;
    }
    markers = [];
    clearAllCalendarData();
    count = 1;

    //route lines are a map layer and can be removed as such
    if (routeLayer != null) {
        map.removeLayer(routeLayer);
        routeLayer = null;
    }
}

function clearAllCalendarData() {
    //clear block bank
    document.getElementById("block-bank").innerHTML = "";

    //clear all days except day 1
    var grid = document.getElementById("calendar-grid");
    while(grid.children.length > 1) {
        grid.removeChild(grid.lastChild);
    }
    dayCount = 1;

    //clear content of day 1
    var day1 = document.getElementById("day-1");
    day1.innerHTML = '<div class="day-header">Day 1</div>';
    
    //redraw markings for day 1
    updateTimeAxis();
}

function draw(){
    if(markers.length < 2) {
        alert("Please add at least 2 points");
        return;
    }

    //days already generated if being restored so cannot clear
    if(pendingRestorePlacements == null) {
        clearAllCalendarData();
    }

    //stores all markers coordinates in a 2d array
    var currentCoords = [];
    var k = 0;
    while(k < markers.length) {
        var lat = markers[k].getLatLng().lat;
        var lng = markers[k].getLatLng().lng;
        currentCoords.push([lng, lat]);
        k++;
    }

    getRoute(currentCoords);
}

async function getRoute(coords){
    if (routeLayer != null) {
        //clears previous routes lines but not markers
        map.removeLayer(routeLayer);
    }

    let response = await fetch("https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson", {
        method: "POST",  
        headers: {
            "Authorization": "Your Api Key Here",     
            "Content-Type": "application/json", 
            "Accept": "application/geo+json"
        },
        body: JSON.stringify({
            coordinates: coords
        })
    }); //all code in let response from online fetch tutorials and from ORS direction service tutorials

    var data = await response.json(); 
    
    var startHour = parseInt(document.getElementById("start-time-input").value);
    var hoursAvailable = 24 - startHour;
    var minutesAvailable = hoursAvailable * 60;
    var segmentTime = data.features[0].properties.segments;
    var max = 0;
    var i = 0;
    
    //finding max travel time for one segment
    while(i < segmentTime.length){
        if(segmentTime[i].duration > max){
            max = segmentTime[i].duration;
        }
        i++;
    }
    
    var maxMinutes = max / 60;

    //if 1 segment is longer than time in day, display error message
    if (maxMinutes > minutesAvailable) {
        alert("A segment is too long!\nLongest segment is " + maxMinutes.toFixed(0) + " mins.\nOnly " + minutesAvailable + " mins available in a day.");
        return; 
    }

    routeLayer = L.geoJSON(data, { style: { color: "blue", weight: 4 } }).addTo(map); //code from tutorial from leafletjs documentation

    var segments = data.features[0].properties.segments;
    addToBank(segments);

    window.orsData = data; //for debugging
}

function addToBank(segments) {
    var bank = document.getElementById("block-bank");
    
    var i = 0;
    var createdBlocks = []; 

    while(i < segments.length) {
        //gathering all needed information from fetch function sent to addToBank as segments
        var durationMinutes = (segments[i].duration / 60); 
        var distKm = (segments[i].distance / 1000).toFixed(1);
        
        var steps = segments[i].steps;
        var stepListHTML = "";
        var s = 0;

        //creating directions in a list form
        while(s < steps.length) {
            stepListHTML += "<li>" + steps[s].instruction + "</li>";
            s++;
        }

        var block = document.createElement("div");
        block.className = "route-block";
        block.draggable = true;
        block.id = "block-" + Math.random();
        block.setAttribute("data-seg-index", i);
        
        //minimum height a block can be is 40px or 20min
        //any shorter and the segment number wouldn't be visible
        var height = durationMinutes * pixelsPerMinute; 
        if(height < 40){
             height = 40 ; 
        }
        block.style.height = height + "px";
        block.style.width = "150px"; 
        
        block.style.position = "relative"; 
        block.style.top = "0px";

        //text inside blocks
        block.innerHTML = `
            <div class="block-time-bar">Duration: ${durationMinutes.toFixed(0)} min</div>
            <strong>Segment ${i+1}:</strong> ${distKm} km
            <details>
                <summary>Directions</summary>
                <ul style="padding-left:15px; margin:5px 0;">
                    ${stepListHTML}
                </ul>
            </details>
        `;

        block.ondragstart = drag;
        bank.appendChild(block); //adds created block to block bank
        createdBlocks.push(block); //adds block to list in case this route call is for loading
        i++;
    }

    //if it's being regenerated/loaded or not
    if (pendingRestorePlacements != null) {
        applyRestoredPlacements(createdBlocks, pendingRestorePlacements);
        pendingRestorePlacements = null; 
    }
}

//if being regenerated then:
function applyRestoredPlacements(blocks, placements) {
    var p = 0;

    //loop through each block
    //if a block is originally contained on the calendar, then using placements and pixel measurements,
    //it will identify where it should be
    while(p < placements.length) {
        var placeData = placements[p];
        
        var targetBlock = null;
        var b = 0;

        //finding correct block to its placement data by matching segment number
        while(b < blocks.length) {
            if(blocks[b].getAttribute("data-seg-index") == placeData.segIndex) {
                targetBlock = blocks[b];
                break;
            }
            b++;
        }

        //moves block to the correct day column
        if(targetBlock) {
            var parent = document.getElementById(placeData.parentId);
            if(parent) {
                parent.appendChild(targetBlock);
                targetBlock.style.position = placeData.position;
                targetBlock.style.top = placeData.top;
                targetBlock.style.width = placeData.width;
                targetBlock.style.left = "2px"; 
            }
        }
        p++;
    }
}

function addDay() {
    dayCount++;
    var grid = document.getElementById("calendar-grid");
    
    //creating and adding a new day column child to calendar grid
    var newCol = document.createElement("div");
    newCol.className = "day-column";
    newCol.id = "day-" + dayCount;
    newCol.setAttribute("ondrop", "drop(event)");
    newCol.setAttribute("ondragover", "allowDrop(event)");

    newCol.innerHTML = `<div class="day-header">Day ${dayCount}</div>`;
    
    var startHour = parseInt(document.getElementById("start-time-input").value);
    var totalHeight = ((24 - startHour) * 120) + headerOffset;
    newCol.style.height = totalHeight + "px";

    //adding hour and half hour markings
    drawGridLines(newCol, startHour);

    grid.appendChild(newCol);
}

function removeDay() {
    if(dayCount > 1) {
        var col = document.getElementById("day-" + dayCount);
        
        //finds all route blocks in a day column then moves the blocks to block bank
        var children = col.children;
        for (var i = children.length - 1; i >= 0; i--) {
            var child = children[i];
            if(child.className.includes("route-block")) {
                var bank = document.getElementById("block-bank");
                bank.appendChild(child);
                
                child.style.position = "relative";
                child.style.top = "0px";
                child.style.left = "0px";
                child.style.width = "150px";
            }
        }

        col.remove();
        dayCount--;
        //daycount and i -- because lists shrink as items are removed
    } 
    else {
        alert("Cannot delete Day 1");
    }
}

//drag and drop functionality

var offsetY_in_block = 0; 

function allowDrop(ev) {
    ev.preventDefault();
}

function drag(ev) {
    ev.dataTransfer.setData("text", ev.target.id);
    var rect = ev.target.getBoundingClientRect();
    //detects height difference between where you dragged the block and top of the block
    //used for non-twitchy drops
    offsetY_in_block = ev.clientY - rect.top;
}

function drop(ev) {
    ev.preventDefault();
    var data = ev.dataTransfer.getData("text");
    var draggedElement = document.getElementById(data);
    
    var target = ev.target;
    var targetId = target.id;
    
    //if dragged over block bank, then move block and set it to block bank styles
    if(targetId == "block-bank" || (target.parentElement && target.parentElement.id == "block-bank")) {
        var bank = document.getElementById("block-bank");
        bank.appendChild(draggedElement);
        draggedElement.style.position = "relative";
        draggedElement.style.top = "0px";
        draggedElement.style.left = "0px";
        draggedElement.style.width = "150px";
        return;
    }

    //else (because of return), find the column and move block
    //if dragged ontop of lines or header, move up the chain until you either find parent day column or don't
    var targetColumn = null;
    
    if (target.className.includes("day-column")) {
        targetColumn = target;
    } 
    else {
        var parent = target.parentElement;
        while(parent && !parent.className.includes("day-column")) {
            parent = parent.parentElement;
        }
        targetColumn = parent;
    }

    //if parent day column is found and isn't null, then proceed
    if(targetColumn) {
        var colRect = targetColumn.getBoundingClientRect();
        var rawTop = ev.clientY - colRect.top - offsetY_in_block;
        
        if (rawTop < 40) {
            rawTop = 40;
        }
        
        var colHeight = targetColumn.clientHeight;
        var blockHeight = draggedElement.clientHeight;

        if ((rawTop + blockHeight) > colHeight) {
            rawTop = colHeight - blockHeight;
        }

        //checking overlap and illogical placement
        var isOverlap = false;
        var placementError = false
        var children = targetColumn.children;
        var i = 0;
        while(i < children.length) { 
            var child = children[i];
            if(child.className.includes("route-block") && child.id !== draggedElement.id) {
                var existingTop = parseInt(child.style.top);
                var existingHeight = parseInt(child.style.height);
                var newTop = rawTop;
                var newBottom = rawTop + blockHeight;
                var existingBottom = existingTop + existingHeight;
                var newIndex = draggedElement.getAttribute("data-seg-index");
                var existingIndex = child.getAttribute("data-seg-index");

                //seeing if overlap occurs
                if (newTop < existingBottom && newBottom > existingTop) {
                    isOverlap = true;   
                }

                //seeing if a block is placed illogically 
                if(newTop < existingTop){ //testing if block is above
                    if(newIndex > existingIndex){
                        placementError = true;
                    }
                }
                else{ //otherwise block is below
                    if(newIndex < existingIndex){
                        placementError = true;
                    }
                }
            }
            i++;
        }

        //if overlap, then error
        if(isOverlap) {
            alert("Cannot place here: Blocks overlap!");
            return; 
        }

        //if placement error, then error
        if(placementError){
            alert("Cannot place here: Placement error!");
            return; 
        }

        //else, because of return, move block to the correct day column place
        //keeping in mind the pointer offset and set style to day column styles
        targetColumn.appendChild(draggedElement);
        draggedElement.style.position = "absolute";
        draggedElement.style.top = rawTop + "px";
        draggedElement.style.left = "2px";
        draggedElement.style.right = "2px";
        draggedElement.style.width = "auto"; 
    }
}

// local storage saving

function toggleStorage() {

    //sees if sidebar is already open or not
    var sidebar = document.getElementById("storage-sidebar");

    //if closed then open the sidebar
    if(sidebar.classList.contains("sidebar-hidden")) {
        sidebar.classList.remove("sidebar-hidden");
        sidebar.classList.add("sidebar-visible");
        loadSavedRoutes();
    } 
    //else then it must be open so close
    else {
        sidebar.classList.add("sidebar-hidden");
        sidebar.classList.remove("sidebar-visible");
    }
}

function saveCurrentRoute() {
    var name = document.getElementById("route-name").value;

    //ensures every route is valid and has a name
    if(name == "") {
        alert("Enter a name");
        return;
    }
    if(markers.length < 2) {
        alert("Create a route first");
        return;
    }

    //gathering all coords from markers
    var coords = [];
    var k = 0;
    while(k < markers.length) {
        coords.push([markers[k].getLatLng().lng, markers[k].getLatLng().lat]);
        k++;
    }

    //gathering all placement data from blocks placed in calendar
    var placements = [];
    var allBlocks = document.getElementsByClassName("route-block");
    var b = 0;
    while(b < allBlocks.length) {
        var blk = allBlocks[b];
        placements.push({
            segIndex: blk.getAttribute("data-seg-index"),
            parentId: blk.parentElement.id,
            top: blk.style.top,
            position: blk.style.position,
            width: blk.style.width
        });
        b++;
    }

    //getting start time
    var startTimeVal = document.getElementById("start-time-input").value;

    //seeing if there is already a list of saved routes
    var existing = localStorage.getItem("routes");
    var cache = [];

    //if yes then copy it to cache variable
    if(existing) {
        cache = JSON.parse(existing);
    }
 
    //nevertheless create and push route object into cache
    cache.push({ 
        name: name, 
        coords: coords,
        placements: placements,
        dayCount: dayCount, 
        startTime: startTimeVal 
    });

    //save cache back into local storage
    localStorage.setItem("routes", JSON.stringify(cache));
    
    alert("Saved!");
    //clears route name value
    document.getElementById("route-name").value = "";

    //updates the list of saved routes
    loadSavedRoutes();
    window.saveCache = cache; //for debugging
}

function loadSavedRoutes() {
    var list = document.getElementById("saved-list");
    list.innerHTML = ""; 

    var existing = localStorage.getItem("routes");
    //gets routes item from local storage

    //if something exists, then display all routes on a menu
    if(existing) {
        var cache = JSON.parse(existing);
        
        var i = 0;

        //add all routes onto the menu
        while(i < cache.length) {

            let row = document.createElement("div");
            row.className = "saved-item-row";

            let item = document.createElement("div");
            item.className = "saved-item";
            item.innerText = cache[i].name;
            
            let routeObj = cache[i];

            //if user clicks on a child, then restore that route
            item.onclick = function() {
                restoreRoute(routeObj);
            };

            //create a deletion button
            let delBtn = document.createElement("button");
            delBtn.innerText = "X";
            delBtn.className = "delete-btn";
            
            let index = i;
            delBtn.onclick = function() {
                deleteRoute(index);
            };

            row.appendChild(item);
            row.appendChild(delBtn);
            list.appendChild(row);
            i++;
        }
    }
}

function deleteRoute(index) {
    if(!confirm("Are you sure you want to delete this route?")) {
        return;
    }

    var existing = localStorage.getItem("routes");
    if(existing) {

        //removes given route from local storage
        var cache = JSON.parse(existing);
        cache.splice(index, 1);
        localStorage.setItem("routes", JSON.stringify(cache));
        loadSavedRoutes(); 
    }
}

function restoreRoute(routeObj) {
    clearMap();
    clearAllCalendarData();

    //restore time axis
    document.getElementById("start-time-input").value = routeObj.startTime;
    updateTimeAxis(); 


    //restore number of day columns
    var savedDays = routeObj.dayCount;
    while(dayCount < savedDays) {
        addDay();
    }

    //regenerate markers
    var savedCoords = routeObj.coords;
    var i = 0;
    while(i < savedCoords.length) {
        var lat = savedCoords[i][1];
        var lng = savedCoords[i][0];
        
        var newMarker = L.marker([lat, lng], {draggable: true}).addTo(map);
        newMarker.bindPopup(`Point ${count}`).openPopup();
        markers.push(newMarker);
        count++;
        i++;
    }

    //allows further functions to know that a loading request is being done
    //not just another routing request
    pendingRestorePlacements = routeObj.placements;

    draw(); 
    toggleStorage(); 
}