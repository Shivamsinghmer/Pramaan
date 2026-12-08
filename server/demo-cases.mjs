// Fictional examples. No resident identities, phone numbers or real reports.
// Each row is [area, report, optional category override].
export const examples = {
  'ration-supply': ['ration', [
    ['Barra','The shop has opened only once this month. Shift workers missed the two-hour collection window.'],
    ['Arya Nagar','The electronic scale resets during weighing. Several families were asked to take sealed bags without weighing them.'],
    ['Gujaini','The grain sacks stored along the damp wall smell musty. Please inspect the stock before the next distribution.'],
    ['Kakadeo','The receipt shows a full allocation but the shop issued only half and promised the balance next week.'],
    ['Bilhaur Dehat','The distribution machine loses network coverage each afternoon. Families are being sent home without grain.']
  ]],
  'city-water': ['water', [
    ['Govind Nagar','The shared handpump by the market has run dry. It is the only public source for our lane and families walk a kilometre for water.'],
    ['Barra','The supply pipe below the lane is leaking through the paving. Water pressure drops before it reaches the upper floors.'],
    ['Shastri Nagar','मरम्मत के बाद भी सुबह नल से बदबूदार पानी आ रहा है। कृपया पानी का नमूना जाँचें।'],
    ['Kakadeo','A broken public tap runs all night outside the bus stop. A replacement valve is needed.'],
    ['Kidwai Nagar','The repaired supply line still delivers water for only ten minutes each morning.'],
    ['Gujaini','The community tank has not filled for two days. The school kitchen is buying water for cooking.'],
    ['Arya Nagar','The isolation valve beside the park is stuck shut. The last row of houses receives no water.'],
    ['Govind Nagar','The drinking water cooler at the public shelter switches on but no water comes out.'],
    ['Barra','A blocked drain is backing up around the water standpost. The water supply itself is working.','sanitation'],
    ['Shastri Nagar','Our street has had low water pressure since the municipal line was extended to the next block.']
  ]],
  'rural-water': ['water', [
    ['Bara Gaon','The school handpump handle has snapped. Children have to cross the main road to get drinking water.'],
    ['Baramau','The village pump starts but cannot lift water to the overhead tank. Three hamlets have missed supply.'],
    ['Bara Daulatpur','गाँव के नल का पानी पीला है। बस्ती के तीनों नलों में यही समस्या है।'],
    ['Barauli, Bilhaur','A joint on the supply main leaks into a field whenever the pump starts. The farthest lane remains dry.'],
    ['Binaur Pratham','The cattle trough line was repaired but the public drinking water point nearby still has no flow.']
  ]],
  'city-power': ['power', [
    ['Kakadeo','One phase has been out since last night. The apartment water pumps cannot run.'],
    ['Kidwai Nagar','Several service connections lose power whenever the market opens. Please check the distribution box capacity.'],
    ['Barra','The voltage fluctuates each evening. Fans stop and lights dim in the entire block.'],
    ['Arya Nagar','A temporary supply cable was removed after road work and the lane was never reconnected.'],
    ['Gujaini','The transformer was serviced yesterday but the homes behind the dispensary still have no electricity.']
  ]],
  'rural-power': ['power', [
    ['Baranda','A feeder fault has shut the village water pump and the health subcentre has switched to backup power.'],
    ['Bilhaur Dehat','The transformer trips repeatedly during irrigation hours, interrupting domestic supply too.'],
    ['Barai Garh','आँधी के बाद से आधे गाँव की बिजली बंद है। बाकी गाँव में आपूर्ति सामान्य है।'],
    ['Bara Gaon','The agricultural feeder works but the household connection to the eastern hamlet was not restored.'],
    ['Bara Daulatpur','The replaced transformer serves the main village but two lanes still have very low voltage.']
  ]],
  'city-roads': ['roads', [
    ['Govind Nagar','An unfilled trench at the market entrance forces pedestrians into moving traffic.'],
    ['Barra','The road surface has sunk over a recently repaired sewer. The depression fills with water after rain.'],
    ['Shastri Nagar','The footpath ramp ends at a raised kerb. Wheelchair users cannot reach the clinic entrance.'],
    ['Arya Nagar','Loose paver blocks at the crossing rock underfoot. The temporary patch washed away.'],
    ['Kakadeo','The contractor resurfaced the junction but left a deep edge at the entrance to our lane.']
  ]],
  'rural-roads': ['roads', [
    ['Barauli, Ghatampur','A washed-out approach to the culvert blocks the school van. A temporary path is needed.'],
    ['Bhatpura Shivrajpur','The last stretch of the village road is impassable after rain. Milk collection vehicles no longer come here.'],
    ['Bhaunatpur','The shoulder has collapsed beside the irrigation channel. Two vehicles cannot pass safely.'],
    ['Binaur Pratham','The bus stop lane was gravelled but the drain outlet still cuts across the road.'],
    ['Baramau','The repaired crossing is open again but the raised lip catches bicycle wheels.']
  ]],
  'pwd-roads': ['roads', [
    ['Bilhaur Dehat','A section of guardrail is missing at the bend on the PWD approach road to the bridge.'],
    ['Bara Gaon','Heavy vehicles have broken the edge of the main district road. Buses now stop in the traffic lane.'],
    ['Bhautikhera','The bridge expansion joint on the district road has a gap wide enough to catch a cycle tyre.'],
    ['Baranda','Potholes remain along the state road near the village turn. Please coordinate a lane closure for patching.'],
    ['Bara Daulatpur','The resurfaced highway approach has no visible lane markings at the school crossing.']
  ]],
  'child-development': ['anganwadi', [
    ['Gujaini','The Anganwadi drinking water filter has failed. Staff are carrying water from a neighbouring building.'],
    ['Bara Gaon','The centre roof leaks over the learning area and mats need to be moved after every shower.'],
    ['Barra','आँगनवाड़ी में दो हफ्ते से पूरक पोषण का वितरण नहीं हुआ है। अगली तारीख भी नहीं बताई गई।'],
    ['Bilhaur Dehat','The weighing scale at the Anganwadi does not return to zero. Growth checks have been postponed.'],
    ['Govind Nagar','The toilet was repaired but the door latch is missing and the centre cannot reopen it for children.']
  ]],
  'city-sanitation': ['sanitation', [
    ['Kidwai Nagar','Sewage has entered several ground-floor courtyards. The drain near the lane entrance is blocked.'],
    ['Kakadeo','The waste collection cart cannot enter our lane. Refuse has piled up beside the vegetable stalls.'],
    ['Arya Nagar','The communal dustbin has a cracked base and leaks onto the walking path.'],
    ['Shastri Nagar','A desilting crew cleared the drain but left the wet sludge outside our houses.'],
    ['Barra','The public toilet reopened after cleaning but the washbasins still have no water.']
  ]],
  'rural-sanitation': ['sanitation', [
    ['Barai Garh','Standing wastewater has cut off the path between the primary school and the village centre.'],
    ['Barauli, Bilhaur','The community toilet soak pit is full. Wastewater is spreading into the adjacent field.'],
    ['Binaur Pratham','Village waste collection has stopped since the cart axle broke last week.'],
    ['Bhaunatpur','नाली साफ की गई लेकिन निकाला हुआ कचरा रास्ते में पड़ा है। बारिश में फिर नाली भर जाती है।'],
    ['Baranda','The village compost enclosure has no gate. Animals scatter the waste back onto the access road.']
  ]],
  'district-intake': ['roads', [
    ['Kanpur Cantonment','A broken drain cover lies at the boundary of the cantonment and city limits. Please confirm which team maintains it.','sanitation'],
    ['Kalyanpur outskirts','The link road near the last bus stop is damaged. Residents are unsure whether the road is rural or municipal.'],
    ['Barauli','The handpump beside the old school no longer works. There are two villages of this name and the tehsil needs confirmation.','water'],
    ['Barra','The street inside the housing colony needs resurfacing. The association says the road has been handed to the municipal team.'],
    ['Kanpur Cantonment','The lane outside the market has missed collection for six days. The two collection crews each refer us to the other.','sanitation']
  ]],
  'priority-review': ['power', [
    ['Barra','A live wire is hanging across the lane after a pole fell. Residents are staying clear and emergency services have been alerted.'],
    ['Govind Nagar','Sparks are coming from the junction box next to the school gate. The entrance has been closed.'],
    ['Kakadeo','An uncovered manhole is hidden under floodwater at a busy crossing. People are being redirected.','sanitation'],
    ['Bilhaur Dehat','A culvert has partly collapsed across the only road to the health centre. Vehicles have been stopped.','roads'],
    ['Kidwai Nagar','A damaged pole is leaning over the bus shelter. The shelter has been cleared while the supply team is contacted.']
  ]]
};
